from __future__ import annotations

import csv
import io
import math
import re
from pathlib import Path
from typing import Annotated, List, Optional, Tuple, Union

from pydantic import BaseModel, Field, field_validator

XML_ILLEGAL_CTRL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")
CLEAN_NUMBER_RE = re.compile(r"^-?(?:0|[1-9]\d*)(?:\.\d+)?$")
MAX_TABLE_COLUMNS = 20

HeaderStr = Annotated[str, Field(max_length=120)]
CellStr = Annotated[str, Field(max_length=500)]
BulletStr = Annotated[str, Field(max_length=500)]
ParagraphStr = Annotated[str, Field(max_length=2000)]


def _strip_xml_ctrl(value: str) -> str:
    return XML_ILLEGAL_CTRL_RE.sub("", str(value or ""))


class DocTable(BaseModel):
    headers: List[HeaderStr] = Field(min_length=1, max_length=MAX_TABLE_COLUMNS)
    rows: List[List[CellStr]] = Field(default_factory=list, max_length=300)

    @field_validator("headers", mode="before")
    @classmethod
    def _clean_headers(cls, values: object) -> object:
        if isinstance(values, list):
            return [_strip_xml_ctrl(v) for v in values]
        return values

    @field_validator("rows", mode="before")
    @classmethod
    def _clean_and_bound_rows(cls, values: object) -> object:
        if isinstance(values, list):
            cleaned: list[list[str]] = []
            for row in values:
                if not isinstance(row, list):
                    raise ValueError("Each table row must be a list of strings.")
                if len(row) > MAX_TABLE_COLUMNS:
                    raise ValueError(f"Table rows may contain at most {MAX_TABLE_COLUMNS} columns.")
                cleaned.append([_strip_xml_ctrl(c) for c in row])
            return cleaned
        return values


class DocSection(BaseModel):
    heading: str = Field(min_length=1, max_length=160)
    paragraphs: List[ParagraphStr] = Field(default_factory=list, max_length=20)
    bullets: List[BulletStr] = Field(default_factory=list, max_length=40)
    table: Optional[DocTable] = None

    @field_validator("heading", mode="before")
    @classmethod
    def _clean_heading(cls, value: object) -> object:
        return _strip_xml_ctrl(str(value)) if value is not None else value

    @field_validator("paragraphs", "bullets", mode="before")
    @classmethod
    def _clean_str_list(cls, values: object) -> object:
        if isinstance(values, list):
            return [_strip_xml_ctrl(v) for v in values]
        return values


class DocDocument(BaseModel):
    title: str = Field(min_length=1, max_length=140)
    subtitle: Optional[str] = Field(default=None, max_length=240)
    sections: List[DocSection] = Field(min_length=1, max_length=40)

    @field_validator("title", mode="before")
    @classmethod
    def _clean_title(cls, value: object) -> object:
        return _strip_xml_ctrl(str(value)) if value is not None else value

    @field_validator("subtitle", mode="before")
    @classmethod
    def _clean_subtitle(cls, value: object) -> object:
        return _strip_xml_ctrl(str(value)) if value is not None else None


def _safe_cell(value: str, *, allow_numeric: bool = False) -> Union[str, int, float]:
    text = _strip_xml_ctrl(value)
    stripped = text.strip()
    if stripped and CLEAN_NUMBER_RE.match(stripped):
        digit_count = sum(1 for ch in stripped if ch.isdigit())
        if allow_numeric and digit_count <= 15:
            if "." in stripped:
                num = float(stripped)
                if math.isfinite(num):
                    return num
            else:
                return int(stripped)
        return stripped
    leading = text.lstrip(" \t\r\n")
    if (text and text[0] in ("=", "+", "-", "@", "\t", "\r")) or (
        leading and leading[0] in ("=", "+", "-", "@")
    ):
        return f"'{text}"
    return text


def build_csv_bytes(doc: DocDocument) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    tables = [s.table for s in doc.sections if s.table]

    if tables:
        first_table = tables[0]
        writer.writerow([_safe_cell(h) for h in first_table.headers])
        for row in first_table.rows:
            writer.writerow([_safe_cell(c) for c in row])

        for extra_table in tables[1:]:
            writer.writerow([])
            writer.writerow([_safe_cell(h) for h in extra_table.headers])
            for row in extra_table.rows:
                writer.writerow([_safe_cell(c) for c in row])

        has_prose = bool(doc.subtitle) or any(s.paragraphs or s.bullets for s in doc.sections)
        if has_prose:
            writer.writerow([])
            writer.writerow(["Section", "Type", "Content"])
            if doc.subtitle:
                writer.writerow([_safe_cell(doc.title), "Subtitle", _safe_cell(doc.subtitle)])
            for sec in doc.sections:
                for p in sec.paragraphs:
                    writer.writerow([_safe_cell(sec.heading), "Paragraph", _safe_cell(p)])
                for b in sec.bullets:
                    writer.writerow([_safe_cell(sec.heading), "Bullet", _safe_cell(b)])
    else:
        writer.writerow(["Section", "Type", "Content"])
        if doc.subtitle:
            writer.writerow([_safe_cell(doc.title), "Subtitle", _safe_cell(doc.subtitle)])
        for sec in doc.sections:
            for p in sec.paragraphs:
                writer.writerow([_safe_cell(sec.heading), "Paragraph", _safe_cell(p)])
            for b in sec.bullets:
                writer.writerow([_safe_cell(sec.heading), "Bullet", _safe_cell(b)])
    return buf.getvalue().encode("utf-8")


_PDF_UNICODE_FONT_CACHE: Optional[Tuple[str, str, bool]] = None
_FONT_CANDIDATES: Tuple[Tuple[str, str], ...] = (
    ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
    ("/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf", "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf"),
    ("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"),
    ("/System/Library/Fonts/Supplemental/Arial Unicode.ttf", "/System/Library/Fonts/Supplemental/Arial Unicode.ttf"),
)
_WINANSI_TRANSLITERATIONS = str.maketrans(
    {
        "₹": "Rs. ",
        "€": "EUR ",
        "£": "GBP ",
        "¥": "JPY ",
        "→": "->",
        "←": "<-",
        "≥": ">=",
        "≤": "<=",
        "×": "x",
        "÷": "/",
        "≈": "~",
        "≠": "!=",
        "✓": "[x]",
        "✔": "[x]",
        "✗": "[ ]",
        "✘": "[ ]",
        "•": "-",
        "–": "-",
        "—": "--",
        "…": "...",
        "‘": "'",
        "’": "'",
        "“": '"',
        "”": '"',
        "\u00a0": " ",
    }
)


def _resolve_pdf_fonts() -> Tuple[str, str, bool]:
    global _PDF_UNICODE_FONT_CACHE
    if _PDF_UNICODE_FONT_CACHE is not None:
        return _PDF_UNICODE_FONT_CACHE

    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    for regular_path, bold_path in _FONT_CANDIDATES:
        reg = Path(regular_path)
        bold = Path(bold_path)
        if reg.is_file() and bold.is_file():
            try:
                pdfmetrics.registerFont(TTFont("AstrasUnicode", str(reg)))
                if bold == reg:
                    pdfmetrics.registerFont(TTFont("AstrasUnicode-Bold", str(reg)))
                else:
                    pdfmetrics.registerFont(TTFont("AstrasUnicode-Bold", str(bold)))
                _PDF_UNICODE_FONT_CACHE = ("AstrasUnicode", "AstrasUnicode-Bold", True)
                return _PDF_UNICODE_FONT_CACHE
            except Exception:
                continue

    _PDF_UNICODE_FONT_CACHE = ("Helvetica", "Helvetica-Bold", False)
    return _PDF_UNICODE_FONT_CACHE


def _pdf_text(value: str, has_unicode_font: bool) -> str:
    cleaned = _strip_xml_ctrl(value)
    if has_unicode_font:
        return cleaned
    transliterated = cleaned.translate(_WINANSI_TRANSLITERATIONS)
    return transliterated.encode("cp1252", errors="replace").decode("cp1252")


def _compute_col_widths(headers: List[str], rows: List[List[str]], total_width: float) -> List[float]:
    col_count = max(1, len(headers))
    weights: List[float] = []
    for c_idx in range(col_count):
        max_len = len(headers[c_idx]) if c_idx < len(headers) else 6
        for row in rows[:50]:
            if c_idx < len(row):
                max_len = max(max_len, len(row[c_idx]))
        # Smooth proportional weight clamped so narrow & wide columns stay readable
        weights.append(min(4.5, max(1.0, (max_len / 12.0))))
    weight_sum = sum(weights) or float(col_count)
    return [(w / weight_sum) * total_width for w in weights]


def build_pdf_bytes(doc: DocDocument) -> bytes:
    from xml.sax.saxutils import escape

    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import cm
    from reportlab.platypus import (
        HRFlowable,
        Paragraph,
        SimpleDocTemplate,
        Spacer,
        Table,
        TableStyle,
    )

    body_font, bold_font, has_unicode = _resolve_pdf_fonts()
    content_width = A4[0] - 3.6 * cm

    def _draw_chrome(canvas, pdf_doc) -> None:  # type: ignore[no-untyped-def]
        canvas.saveState()
        width, height = A4
        canvas.setFillColor(colors.HexColor("#2563EB"))
        canvas.rect(0, height - 8, width, 8, stroke=0, fill=1)
        canvas.setStrokeColor(colors.HexColor("#CBD5E1"))
        canvas.setLineWidth(0.5)
        canvas.line(1.8 * cm, 1.35 * cm, width - 1.8 * cm, 1.35 * cm)
        canvas.setFont(body_font, 8)
        canvas.setFillColor(colors.HexColor("#64748B"))
        canvas.drawString(1.8 * cm, 0.9 * cm, "Astras AI Document Studio")
        canvas.drawRightString(width - 1.8 * cm, 0.9 * cm, f"Page {pdf_doc.page}")
        canvas.restoreState()

    buf = io.BytesIO()
    pdf = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=1.8 * cm,
        rightMargin=1.8 * cm,
        topMargin=1.9 * cm,
        bottomMargin=1.9 * cm,
        title=_pdf_text(doc.title, has_unicode),
    )
    styles = getSampleStyleSheet()
    eyebrow_style = ParagraphStyle(
        "AstrasEyebrow",
        parent=styles["Normal"],
        fontSize=8,
        fontName=bold_font,
        textColor=colors.HexColor("#2563EB"),
        spaceAfter=4,
    )
    title_style = ParagraphStyle(
        "AstrasTitle",
        parent=styles["Title"],
        fontName=bold_font,
        fontSize=22,
        leading=26,
        alignment=0,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=6,
    )
    sub_style = ParagraphStyle(
        "AstrasSub",
        parent=styles["Normal"],
        fontName=body_font,
        fontSize=10.5,
        leading=14,
        textColor=colors.HexColor("#475569"),
        spaceAfter=10,
    )
    h2_style = ParagraphStyle(
        "AstrasH2",
        parent=styles["Heading2"],
        fontName=bold_font,
        fontSize=12.5,
        leading=16,
        textColor=colors.HexColor("#0F172A"),
        spaceBefore=14,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "AstrasBody",
        parent=styles["Normal"],
        fontName=body_font,
        fontSize=9.8,
        leading=14.2,
        textColor=colors.HexColor("#334155"),
        spaceAfter=6,
    )
    bullet_style = ParagraphStyle(
        "AstrasBullet",
        parent=body_style,
        leftIndent=12,
        firstLineIndent=-8,
        spaceAfter=4,
    )
    cell_header_style = ParagraphStyle(
        "AstrasCellHeader",
        parent=styles["Normal"],
        fontName=bold_font,
        fontSize=8.2,
        leading=10.5,
        textColor=colors.white,
        wordWrap="CJK",
    )
    cell_body_style = ParagraphStyle(
        "AstrasCellBody",
        parent=styles["Normal"],
        fontName=body_font,
        fontSize=8.0,
        leading=10.5,
        textColor=colors.HexColor("#1E293B"),
        wordWrap="CJK",
    )

    story = [
        Paragraph("EXECUTIVE BRIEF", eyebrow_style),
        Paragraph(escape(_pdf_text(doc.title, has_unicode)), title_style),
    ]
    if doc.subtitle:
        story.append(Paragraph(escape(_pdf_text(doc.subtitle, has_unicode)), sub_style))
    story.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor("#E2E8F0"), spaceAfter=10))

    for sec in doc.sections:
        story.append(Paragraph(escape(_pdf_text(sec.heading, has_unicode)), h2_style))
        for p in sec.paragraphs:
            story.append(Paragraph(escape(_pdf_text(p, has_unicode)), body_style))
        for b in sec.bullets:
            story.append(
                Paragraph(
                    f"<font color='#2563EB'>&bull;</font>  {escape(_pdf_text(b, has_unicode))}",
                    bullet_style,
                )
            )
        if sec.table:
            col_count = len(sec.table.headers)
            norm_rows = [
                [row[i] if i < len(row) else "" for i in range(col_count)]
                for row in sec.table.rows
            ]
            col_widths = _compute_col_widths(sec.table.headers, norm_rows, content_width)
            table_data = [
                [Paragraph(escape(_pdf_text(h, has_unicode)), cell_header_style) for h in sec.table.headers]
            ]
            for row in norm_rows:
                table_data.append(
                    [Paragraph(escape(_pdf_text(c, has_unicode)), cell_body_style) for c in row]
                )
            tbl = Table(table_data, colWidths=col_widths, repeatRows=1)
            tbl.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
                        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F1F5F9")]),
                        ("LINEBELOW", (0, 0), (-1, 0), 1.2, colors.HexColor("#2563EB")),
                        ("GRID", (0, 1), (-1, -1), 0.35, colors.HexColor("#CBD5E1")),
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                        ("TOPPADDING", (0, 0), (-1, -1), 5),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                        ("LEFTPADDING", (0, 0), (-1, -1), 6),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                    ]
                )
            )
            story.append(Spacer(1, 6))
            story.append(tbl)
            story.append(Spacer(1, 10))

    pdf.build(story, onFirstPage=_draw_chrome, onLaterPages=_draw_chrome)
    return buf.getvalue()


def build_xlsx_bytes(doc: DocDocument) -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    ws = wb.active
    if ws is None:
        ws = wb.create_sheet("Summary")
    ws.title = "Summary"
    ws.views.sheetView[0].showGridLines = True

    banner_fill = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")
    sub_fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
    section_fill = PatternFill(start_color="DBEAFE", end_color="DBEAFE", fill_type="solid")
    header_fill = PatternFill(start_color="1E40AF", end_color="1E40AF", fill_type="solid")
    zebra_fill = PatternFill(start_color="F1F5F9", end_color="F1F5F9", fill_type="solid")
    thin_side = Side(style="thin", color="CBD5E1")
    border = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)

    max_table_cols = max((len(s.table.headers) for s in doc.sections if s.table), default=0)
    col_count = max(3, max_table_cols)

    row_cursor = 1
    # Executive Title Banner
    ws.merge_cells(start_row=row_cursor, start_column=1, end_row=row_cursor, end_column=col_count)
    title_cell = ws.cell(row=row_cursor, column=1, value=_safe_cell(doc.title))
    title_cell.fill = banner_fill
    title_cell.font = Font(color="FFFFFF", bold=True, size=14)
    title_cell.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[row_cursor].height = 30
    row_cursor += 1

    if doc.subtitle:
        ws.merge_cells(start_row=row_cursor, start_column=1, end_row=row_cursor, end_column=col_count)
        sub_cell = ws.cell(row=row_cursor, column=1, value=_safe_cell(doc.subtitle))
        sub_cell.fill = sub_fill
        sub_cell.font = Font(color="CBD5E1", italic=True, size=10.5)
        sub_cell.alignment = Alignment(horizontal="left", vertical="center", indent=1, wrap_text=True)
        ws.row_dimensions[row_cursor].height = 22
        row_cursor += 1

    freeze_row = row_cursor

    for sec in doc.sections:
        ws.merge_cells(start_row=row_cursor, start_column=1, end_row=row_cursor, end_column=col_count)
        sec_cell = ws.cell(row=row_cursor, column=1, value=_safe_cell(sec.heading))
        sec_cell.fill = section_fill
        sec_cell.font = Font(color="0F172A", bold=True, size=11)
        sec_cell.alignment = Alignment(horizontal="left", vertical="center", indent=1)
        sec_cell.border = border
        ws.row_dimensions[row_cursor].height = 22
        row_cursor += 1

        for p in sec.paragraphs:
            ws.merge_cells(start_row=row_cursor, start_column=1, end_row=row_cursor, end_column=col_count)
            p_cell = ws.cell(row=row_cursor, column=1, value=_safe_cell(p))
            p_cell.alignment = Alignment(horizontal="left", vertical="top", wrap_text=True)
            p_cell.border = border
            row_cursor += 1

        for b in sec.bullets:
            ws.merge_cells(start_row=row_cursor, start_column=1, end_row=row_cursor, end_column=col_count)
            b_cell = ws.cell(row=row_cursor, column=1, value=_safe_cell(f"• {b}"))
            b_cell.alignment = Alignment(horizontal="left", vertical="top", indent=1, wrap_text=True)
            b_cell.border = border
            row_cursor += 1

        if sec.table:
            t_cols = len(sec.table.headers)
            for c_idx, h in enumerate(sec.table.headers, start=1):
                h_cell = ws.cell(row=row_cursor, column=c_idx, value=_safe_cell(h))
                h_cell.fill = header_fill
                h_cell.font = Font(color="FFFFFF", bold=True, size=10)
                h_cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
                h_cell.border = border
            ws.row_dimensions[row_cursor].height = 22
            row_cursor += 1

            for r_offset, row in enumerate(sec.table.rows):
                for c_idx in range(1, t_cols + 1):
                    raw_val = row[c_idx - 1] if c_idx - 1 < len(row) else ""
                    cell = ws.cell(
                        row=row_cursor,
                        column=c_idx,
                        value=_safe_cell(raw_val, allow_numeric=True),
                    )
                    cell.border = border
                    cell.alignment = Alignment(vertical="top", wrap_text=True)
                    if r_offset % 2 == 1:
                        cell.fill = zebra_fill
                row_cursor += 1

        row_cursor += 1

    ws.freeze_panes = f"A{freeze_row}"
    for col_idx in range(1, col_count + 1):
        max_len = 14
        for r_idx in range(freeze_row, row_cursor):
            val = ws.cell(row=r_idx, column=col_idx).value
            if val is not None:
                text = str(val)
                if len(text) <= 80:
                    max_len = max(max_len, len(text))
                else:
                    max_len = max(max_len, 45)
        ws.column_dimensions[get_column_letter(col_idx)].width = min(50, max(14, max_len + 4))

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def build_docx_bytes(doc: DocDocument) -> bytes:
    from docx import Document
    from docx.oxml import parse_xml
    from docx.oxml.ns import nsdecls
    from docx.shared import Pt, RGBColor

    word = Document()
    title_p = word.add_heading(_strip_xml_ctrl(doc.title), level=0)
    for run in title_p.runs:
        run.font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)
    if doc.subtitle:
        sub = word.add_paragraph(_strip_xml_ctrl(doc.subtitle))
        for run in sub.runs:
            run.font.size = Pt(11)
            run.font.color.rgb = RGBColor(0x47, 0x55, 0x69)

    for sec in doc.sections:
        h = word.add_heading(_strip_xml_ctrl(sec.heading), level=1)
        for run in h.runs:
            run.font.color.rgb = RGBColor(0x1D, 0x4E, 0xD8)
        for p in sec.paragraphs:
            para = word.add_paragraph(_strip_xml_ctrl(p))
            para.paragraph_format.space_after = Pt(6)
        for b in sec.bullets:
            word.add_paragraph(_strip_xml_ctrl(b), style="List Bullet")
        if sec.table:
            cols = len(sec.table.headers)
            tbl = word.add_table(rows=1, cols=cols)
            tbl.style = "Table Grid"
            for idx, h_text in enumerate(sec.table.headers):
                cell = tbl.rows[0].cells[idx]
                cell.text = _strip_xml_ctrl(h_text)
                shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="0F172A"/>')
                cell._tc.get_or_add_tcPr().append(shading)
                for p in cell.paragraphs:
                    for run in p.runs:
                        run.bold = True
                        run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
            for r in sec.table.rows:
                row_cells = tbl.add_row().cells
                for idx in range(cols):
                    row_cells[idx].text = _strip_xml_ctrl(r[idx]) if idx < len(r) else ""

    buf = io.BytesIO()
    word.save(buf)
    return buf.getvalue()


def _estimate_line_height_inches(lines: List[str], font_pt: int = 14) -> float:
    chars_per_line = max(45, int(105 * (14 / max(10, font_pt))))
    total_visual_lines = 0
    for line in lines:
        total_visual_lines += max(1, math.ceil(len(line) / chars_per_line))
    line_in = (font_pt * 1.38) / 72.0
    spacing_in = len(lines) * (8.0 / 72.0)
    return total_visual_lines * line_in + spacing_in + 0.18


def _paginate_lines(lines: List[str], max_height_in: float = 4.9, font_pt: int = 14) -> List[List[str]]:
    if not lines:
        return []
    pages: List[List[str]] = []
    current: List[str] = []
    for line in lines:
        candidate = current + [line]
        if current and _estimate_line_height_inches(candidate, font_pt) > max_height_in:
            pages.append(current)
            current = [line]
        else:
            current = candidate
    if current:
        pages.append(current)
    return pages


def build_pptx_bytes(doc: DocDocument) -> bytes:
    from pptx import Presentation
    from pptx.dml.color import RGBColor
    from pptx.enum.shapes import MSO_SHAPE
    from pptx.util import Inches, Pt

    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank = prs.slide_layouts[6]

    def _fill_bg(slide, hex_rgb: Tuple[int, int, int]) -> None:  # type: ignore[no-untyped-def]
        fill = slide.background.fill
        fill.solid()
        fill.fore_color.rgb = RGBColor(*hex_rgb)

    def _new_content_slide(heading: str, slide_num: int):  # type: ignore[no-untyped-def]
        slide = prs.slides.add_slide(blank)
        _fill_bg(slide, (0xF8, 0xFA, 0xFC))
        accent = slide.shapes.add_shape(
            MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(13.333), Inches(0.1)
        )
        accent.fill.solid()
        accent.fill.fore_color.rgb = RGBColor(0x25, 0x63, 0xEB)
        accent.line.fill.background()

        h_box = slide.shapes.add_textbox(Inches(0.8), Inches(0.45), Inches(11.7), Inches(0.75))
        htf = h_box.text_frame
        htf.word_wrap = True
        hp = htf.paragraphs[0]
        hp.text = _strip_xml_ctrl(heading)
        hp.font.size = Pt(24 if len(heading) > 65 else 28)
        hp.font.bold = True
        hp.font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)

        num_box = slide.shapes.add_textbox(Inches(11.5), Inches(6.95), Inches(1.1), Inches(0.35))
        np = num_box.text_frame.paragraphs[0]
        np.text = f"{slide_num}"
        np.font.size = Pt(10)
        np.font.color.rgb = RGBColor(0x64, 0x74, 0x8B)
        return slide

    def _render_table(slide, headers: List[str], rows: List[List[str]], top_in: float) -> None:  # type: ignore[no-untyped-def]
        col_count = len(headers)
        row_count = len(rows) + 1
        avail_h = max(1.2, 6.75 - top_in)
        tbl_h = min(avail_h, max(0.8, 0.48 * row_count))
        font_size = 10.0 if col_count <= 6 else (8.5 if col_count <= 10 else 7.5)
        tbl = slide.shapes.add_table(
            row_count, col_count, Inches(0.8), Inches(top_in), Inches(11.7), Inches(tbl_h)
        ).table
        for c_idx, h in enumerate(headers):
            cell = tbl.cell(0, c_idx)
            cell.fill.solid()
            cell.fill.fore_color.rgb = RGBColor(0x0F, 0x17, 0x2A)
            cell.text = _strip_xml_ctrl(h)
            for para in cell.text_frame.paragraphs:
                for run in para.runs:
                    run.font.size = Pt(font_size + 0.5)
                    run.font.bold = True
                    run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
        for r_idx, row in enumerate(rows):
            for c_idx in range(col_count):
                cell = tbl.cell(r_idx + 1, c_idx)
                cell.text = _strip_xml_ctrl(row[c_idx]) if c_idx < len(row) else ""
                for para in cell.text_frame.paragraphs:
                    for run in para.runs:
                        run.font.size = Pt(font_size)
                        run.font.color.rgb = RGBColor(0x1E, 0x29, 0x3B)

    # Executive Dark Cover Slide
    cover = prs.slides.add_slide(blank)
    _fill_bg(cover, (0x05, 0x09, 0x16))
    bar = cover.shapes.add_shape(
        MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(13.333), Inches(0.14)
    )
    bar.fill.solid()
    bar.fill.fore_color.rgb = RGBColor(0x3B, 0x82, 0xF6)
    bar.line.fill.background()

    title_box = cover.shapes.add_textbox(Inches(0.9), Inches(2.4), Inches(11.5), Inches(1.9))
    tf = title_box.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = _strip_xml_ctrl(doc.title)
    p.font.size = Pt(38 if len(doc.title) > 50 else 42)
    p.font.bold = True
    p.font.color.rgb = RGBColor(0xF8, 0xFA, 0xFC)

    if doc.subtitle:
        sub_box = cover.shapes.add_textbox(Inches(0.9), Inches(4.3), Inches(10.5), Inches(1.1))
        stf = sub_box.text_frame
        stf.word_wrap = True
        sp = stf.paragraphs[0]
        sp.text = _strip_xml_ctrl(doc.subtitle)
        sp.font.size = Pt(18)
        sp.font.color.rgb = RGBColor(0x94, 0xA3, 0xB8)

    footer_box = cover.shapes.add_textbox(Inches(0.9), Inches(6.6), Inches(6), Inches(0.4))
    fp = footer_box.text_frame.paragraphs[0]
    fp.text = "ASTRAS AI  ·  EXECUTIVE PRESENTATION"
    fp.font.size = Pt(10)
    fp.font.bold = True
    fp.font.color.rgb = RGBColor(0x60, 0xA5, 0xFA)

    slide_num = 2
    for sec in doc.sections:
        lines = [_strip_xml_ctrl(par) for par in sec.paragraphs] + [
            f"•  {_strip_xml_ctrl(b)}" for b in sec.bullets
        ]
        line_pages = _paginate_lines(lines, max_height_in=4.8, font_pt=14)
        table_placed = False

        if not line_pages and sec.table:
            rows_per_slide = 8
            row_chunks = [
                sec.table.rows[i : i + rows_per_slide]
                for i in range(0, max(1, len(sec.table.rows)), rows_per_slide)
            ]
            for c_idx, r_chunk in enumerate(row_chunks):
                heading = sec.heading if c_idx == 0 else f"{sec.heading} (cont.)"
                slide = _new_content_slide(heading, slide_num)
                slide_num += 1
                _render_table(slide, sec.table.headers, r_chunk, top_in=1.55)
            table_placed = True

        for p_idx, page_lines in enumerate(line_pages):
            heading = sec.heading if p_idx == 0 else f"{sec.heading} (cont.)"
            slide = _new_content_slide(heading, slide_num)
            slide_num += 1

            est_h = _estimate_line_height_inches(page_lines, font_pt=14)
            box_h = min(5.1, est_h)
            b_box = slide.shapes.add_textbox(Inches(0.8), Inches(1.4), Inches(11.7), Inches(box_h))
            btf = b_box.text_frame
            btf.word_wrap = True
            for i, line in enumerate(page_lines):
                bp = btf.paragraphs[0] if i == 0 else btf.add_paragraph()
                bp.text = line
                bp.font.size = Pt(14)
                bp.font.color.rgb = RGBColor(0x33, 0x41, 0x55)
                bp.space_after = Pt(8)

            # Place table on the last text slide if vertical space remains cleanly
            is_last_text_page = p_idx == len(line_pages) - 1
            next_top_in = 1.4 + box_h + 0.25
            if is_last_text_page and sec.table and (6.75 - next_top_in) >= 2.0:
                rows_fit = max(1, int((6.75 - next_top_in) / 0.5) - 1)
                first_chunk = sec.table.rows[:rows_fit]
                _render_table(slide, sec.table.headers, first_chunk, top_in=next_top_in)
                remaining_rows = sec.table.rows[rows_fit:]
                rows_per_slide = 8
                for start in range(0, len(remaining_rows), rows_per_slide):
                    cont_slide = _new_content_slide(f"{sec.heading} (table cont.)", slide_num)
                    slide_num += 1
                    _render_table(
                        cont_slide,
                        sec.table.headers,
                        remaining_rows[start : start + rows_per_slide],
                        top_in=1.55,
                    )
                table_placed = True

        if sec.table and not table_placed:
            rows_per_slide = 8
            row_chunks = [
                sec.table.rows[i : i + rows_per_slide]
                for i in range(0, max(1, len(sec.table.rows)), rows_per_slide)
            ]
            for c_idx, r_chunk in enumerate(row_chunks):
                suffix = " (table)" if c_idx == 0 else " (table cont.)"
                cont_slide = _new_content_slide(f"{sec.heading}{suffix}", slide_num)
                slide_num += 1
                _render_table(cont_slide, sec.table.headers, r_chunk, top_in=1.55)

        if not line_pages and not sec.table:
            _new_content_slide(sec.heading, slide_num)
            slide_num += 1

    buf = io.BytesIO()
    prs.save(buf)
    return buf.getvalue()
