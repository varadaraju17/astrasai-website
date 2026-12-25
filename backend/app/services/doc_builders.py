from __future__ import annotations

import csv
import io
from typing import List, Optional

from pydantic import BaseModel, Field


class DocTable(BaseModel):
    headers: List[str] = Field(min_length=1, max_length=20)
    rows: List[List[str]] = Field(default_factory=list, max_length=300)


class DocSection(BaseModel):
    heading: str = Field(min_length=1, max_length=140)
    paragraphs: List[str] = Field(default_factory=list, max_length=20)
    bullets: List[str] = Field(default_factory=list, max_length=40)
    table: Optional[DocTable] = None


class DocDocument(BaseModel):
    title: str = Field(min_length=1, max_length=140)
    subtitle: Optional[str] = Field(default=None, max_length=240)
    sections: List[DocSection] = Field(min_length=1, max_length=40)


def _safe_cell(value: str) -> str:
    text = str(value or "")
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text


def build_csv_bytes(doc: DocDocument) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    first_table = next((s.table for s in doc.sections if s.table), None)
    if first_table:
        writer.writerow([_safe_cell(h) for h in first_table.headers])
        for row in first_table.rows:
            writer.writerow([_safe_cell(c) for c in row])
    else:
        writer.writerow(["Section", "Type", "Content"])
        for sec in doc.sections:
            for p in sec.paragraphs:
                writer.writerow([_safe_cell(sec.heading), "Paragraph", _safe_cell(p)])
            for b in sec.bullets:
                writer.writerow([_safe_cell(sec.heading), "Bullet", _safe_cell(b)])
    return buf.getvalue().encode("utf-8")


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

    def _draw_chrome(canvas, pdf_doc) -> None:  # type: ignore[no-untyped-def]
        canvas.saveState()
        width, height = A4
        # Top electric sapphire accent strip
        canvas.setFillColor(colors.HexColor("#2563EB"))
        canvas.rect(0, height - 8, width, 8, stroke=0, fill=1)
        # Subtle footer line & metadata
        canvas.setStrokeColor(colors.HexColor("#CBD5E1"))
        canvas.setLineWidth(0.5)
        canvas.line(1.8 * cm, 1.35 * cm, width - 1.8 * cm, 1.35 * cm)
        canvas.setFont("Helvetica", 8)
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
        title=doc.title,
    )
    styles = getSampleStyleSheet()
    eyebrow_style = ParagraphStyle(
        "AstrasEyebrow",
        parent=styles["Normal"],
        fontSize=8,
        fontName="Helvetica-Bold",
        textColor=colors.HexColor("#2563EB"),
        spaceAfter=4,
    )
    title_style = ParagraphStyle(
        "AstrasTitle",
        parent=styles["Title"],
        fontSize=22,
        leading=26,
        alignment=0,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=6,
    )
    sub_style = ParagraphStyle(
        "AstrasSub",
        parent=styles["Normal"],
        fontSize=10.5,
        leading=14,
        textColor=colors.HexColor("#475569"),
        spaceAfter=10,
    )
    h2_style = ParagraphStyle(
        "AstrasH2",
        parent=styles["Heading2"],
        fontSize=12.5,
        leading=16,
        textColor=colors.HexColor("#0F172A"),
        spaceBefore=14,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "AstrasBody",
        parent=styles["Normal"],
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

    story = [
        Paragraph("EXECUTIVE BRIEF", eyebrow_style),
        Paragraph(escape(doc.title), title_style),
    ]
    if doc.subtitle:
        story.append(Paragraph(escape(doc.subtitle), sub_style))
    story.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor("#E2E8F0"), spaceAfter=10))

    for sec in doc.sections:
        story.append(Paragraph(escape(sec.heading), h2_style))
        for p in sec.paragraphs:
            story.append(Paragraph(escape(p), body_style))
        for b in sec.bullets:
            story.append(Paragraph(f"<font color='#2563EB'>&bull;</font>  {escape(b)}", bullet_style))
        if sec.table:
            data = [sec.table.headers] + sec.table.rows
            tbl = Table(data, repeatRows=1)
            tbl.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
                        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F1F5F9")]),
                        ("LINEBELOW", (0, 0), (-1, 0), 1.2, colors.HexColor("#2563EB")),
                        ("GRID", (0, 1), (-1, -1), 0.35, colors.HexColor("#CBD5E1")),
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                        ("TOPPADDING", (0, 0), (-1, -1), 6),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                        ("LEFTPADDING", (0, 0), (-1, -1), 7),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 7),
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
    ws.title = "Summary"
    ws.views.sheetView[0].showGridLines = True

    banner_fill = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")
    header_fill = PatternFill(start_color="1E40AF", end_color="1E40AF", fill_type="solid")
    zebra_fill = PatternFill(start_color="F1F5F9", end_color="F1F5F9", fill_type="solid")
    thin_side = Side(style="thin", color="CBD5E1")
    border = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)

    first_table = next((s.table for s in doc.sections if s.table), None)
    headers = first_table.headers if first_table else ["Section", "Type", "Content"]
    col_count = max(1, len(headers))

    # Executive Title Banner
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=col_count)
    title_cell = ws.cell(row=1, column=1, value=_safe_cell(doc.title))
    title_cell.fill = banner_fill
    title_cell.font = Font(color="FFFFFF", bold=True, size=14)
    title_cell.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[1].height = 30

    ws.append([_safe_cell(h) for h in headers])
    for col_idx in range(1, col_count + 1):
        cell = ws.cell(row=2, column=col_idx)
        cell.fill = header_fill
        cell.font = Font(color="FFFFFF", bold=True, size=10)
        cell.alignment = Alignment(horizontal="left", vertical="center")
        cell.border = border
    ws.row_dimensions[2].height = 22

    rows_data = (
        first_table.rows
        if first_table
        else [
            [sec.heading, "Paragraph", p] for sec in doc.sections for p in sec.paragraphs
        ]
        + [[sec.heading, "Highlight", b] for sec in doc.sections for b in sec.bullets]
    )

    for r_idx, row in enumerate(rows_data, start=3):
        ws.append([_safe_cell(c) for c in row])
        for c_idx in range(1, col_count + 1):
            cell = ws.cell(row=r_idx, column=c_idx)
            cell.border = border
            cell.alignment = Alignment(vertical="top", wrap_text=True)
            if r_idx % 2 == 1:
                cell.fill = zebra_fill

    ws.freeze_panes = "A3"
    for col_idx, column_cells in enumerate(ws.columns, start=1):
        max_len = max((len(str(c.value or "")) for c in column_cells[1:]), default=14)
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
    title_p = word.add_heading(doc.title, level=0)
    for run in title_p.runs:
        run.font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)
    if doc.subtitle:
        sub = word.add_paragraph(doc.subtitle)
        for run in sub.runs:
            run.font.size = Pt(11)
            run.font.color.rgb = RGBColor(0x47, 0x55, 0x69)

    for sec in doc.sections:
        h = word.add_heading(sec.heading, level=1)
        for run in h.runs:
            run.font.color.rgb = RGBColor(0x1D, 0x4E, 0xD8)
        for p in sec.paragraphs:
            para = word.add_paragraph(p)
            para.paragraph_format.space_after = Pt(6)
        for b in sec.bullets:
            word.add_paragraph(b, style="List Bullet")
        if sec.table:
            cols = len(sec.table.headers)
            tbl = word.add_table(rows=1, cols=cols)
            tbl.style = "Table Grid"
            for idx, h_text in enumerate(sec.table.headers):
                cell = tbl.rows[0].cells[idx]
                cell.text = h_text
                shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="0F172A"/>')
                cell._tc.get_or_add_tcPr().append(shading)
                for p in cell.paragraphs:
                    for run in p.runs:
                        run.bold = True
                        run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
            for r in sec.table.rows:
                row_cells = tbl.add_row().cells
                for idx in range(cols):
                    row_cells[idx].text = r[idx] if idx < len(r) else ""

    buf = io.BytesIO()
    word.save(buf)
    return buf.getvalue()


def build_pptx_bytes(doc: DocDocument) -> bytes:
    from pptx import Presentation
    from pptx.dml.color import RGBColor
    from pptx.enum.shapes import MSO_SHAPE
    from pptx.util import Inches, Pt

    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank = prs.slide_layouts[6]

    def _fill_bg(slide, hex_rgb: tuple[int, int, int]) -> None:  # type: ignore[no-untyped-def]
        fill = slide.background.fill
        fill.solid()
        fill.fore_color.rgb = RGBColor(*hex_rgb)

    # Executive Dark Cover Slide
    cover = prs.slides.add_slide(blank)
    _fill_bg(cover, (0x05, 0x09, 0x16))
    bar = cover.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(13.333), Inches(0.14))
    bar.fill.solid()
    bar.fill.fore_color.rgb = RGBColor(0x3B, 0x82, 0xF6)
    bar.line.fill.background()

    title_box = cover.shapes.add_textbox(Inches(0.9), Inches(2.5), Inches(11.5), Inches(1.8))
    tf = title_box.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = doc.title
    p.font.size = Pt(42)
    p.font.bold = True
    p.font.color.rgb = RGBColor(0xF8, 0xFA, 0xFC)

    if doc.subtitle:
        sub_box = cover.shapes.add_textbox(Inches(0.9), Inches(4.25), Inches(10.5), Inches(1.0))
        stf = sub_box.text_frame
        stf.word_wrap = True
        sp = stf.paragraphs[0]
        sp.text = doc.subtitle
        sp.font.size = Pt(18)
        sp.font.color.rgb = RGBColor(0x94, 0xA3, 0xB8)

    footer_box = cover.shapes.add_textbox(Inches(0.9), Inches(6.6), Inches(6), Inches(0.4))
    fp = footer_box.text_frame.paragraphs[0]
    fp.text = "ASTRAS AI  ·  EXECUTIVE PRESENTATION"
    fp.font.size = Pt(10)
    fp.font.bold = True
    fp.font.color.rgb = RGBColor(0x60, 0xA5, 0xFA)

    # Clean Content Slides
    for slide_num, sec in enumerate(doc.sections[:20], start=2):
        slide = prs.slides.add_slide(blank)
        _fill_bg(slide, (0xF8, 0xFA, 0xFC))
        accent = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(13.333), Inches(0.1))
        accent.fill.solid()
        accent.fill.fore_color.rgb = RGBColor(0x25, 0x63, 0xEB)
        accent.line.fill.background()

        h_box = slide.shapes.add_textbox(Inches(0.8), Inches(0.55), Inches(11.7), Inches(0.8))
        hp = h_box.text_frame.paragraphs[0]
        hp.text = sec.heading
        hp.font.size = Pt(28)
        hp.font.bold = True
        hp.font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)

        lines = sec.paragraphs[:4] + [f"•  {b}" for b in sec.bullets[:7]]
        if lines:
            b_box = slide.shapes.add_textbox(Inches(0.8), Inches(1.55), Inches(11.7), Inches(2.5))
            btf = b_box.text_frame
            btf.word_wrap = True
            for i, line in enumerate(lines):
                bp = btf.paragraphs[0] if i == 0 else btf.add_paragraph()
                bp.text = line[:260]
                bp.font.size = Pt(16)
                bp.font.color.rgb = RGBColor(0x33, 0x41, 0x55)
                bp.space_after = Pt(10)

        if sec.table and len(sec.table.headers) <= 6 and len(sec.table.rows) <= 8:
            rows = len(sec.table.rows) + 1
            cols = len(sec.table.headers)
            top_pos = Inches(4.0) if lines else Inches(1.75)
            tbl = slide.shapes.add_table(
                rows, cols, Inches(0.8), top_pos, Inches(11.7), Inches(0.45 * rows)
            ).table
            for c_idx, h in enumerate(sec.table.headers):
                cell = tbl.cell(0, c_idx)
                cell.fill.solid()
                cell.fill.fore_color.rgb = RGBColor(0x0F, 0x17, 0x2A)
                cell.text = h[:45]
                for p in cell.text_frame.paragraphs:
                    for run in p.runs:
                        run.font.size = Pt(11)
                        run.font.bold = True
                        run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
            for r_idx, row in enumerate(sec.table.rows):
                for c_idx in range(cols):
                    cell = tbl.cell(r_idx + 1, c_idx)
                    cell.text = row[c_idx][:55] if c_idx < len(row) else ""
                    for p in cell.text_frame.paragraphs:
                        for run in p.runs:
                            run.font.size = Pt(10.5)
                            run.font.color.rgb = RGBColor(0x1E, 0x29, 0x3B)

        num_box = slide.shapes.add_textbox(Inches(11.5), Inches(6.95), Inches(1.1), Inches(0.35))
        np = num_box.text_frame.paragraphs[0]
        np.text = f"{slide_num}"
        np.font.size = Pt(10)
        np.font.color.rgb = RGBColor(0x64, 0x74, 0x8B)

    buf = io.BytesIO()
    prs.save(buf)
    return buf.getvalue()
