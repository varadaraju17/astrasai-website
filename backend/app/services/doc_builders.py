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
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    buf = io.BytesIO()
    pdf = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=1.8 * cm,
        rightMargin=1.8 * cm,
        topMargin=1.8 * cm,
        bottomMargin=1.8 * cm,
        title=doc.title,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "AstrasTitle",
        parent=styles["Title"],
        fontSize=20,
        textColor=colors.HexColor("#0f172a"),
        spaceAfter=6,
    )
    sub_style = ParagraphStyle(
        "AstrasSub",
        parent=styles["Normal"],
        fontSize=10,
        textColor=colors.HexColor("#475569"),
        spaceAfter=14,
    )
    h2_style = ParagraphStyle(
        "AstrasH2",
        parent=styles["Heading2"],
        fontSize=13,
        textColor=colors.HexColor("#1d4ed8"),
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = ParagraphStyle("AstrasBody", parent=styles["Normal"], fontSize=10, spaceAfter=6)

    story = [Paragraph(escape(doc.title), title_style)]
    if doc.subtitle:
        story.append(Paragraph(escape(doc.subtitle), sub_style))

    for sec in doc.sections:
        story.append(Paragraph(escape(sec.heading), h2_style))
        for p in sec.paragraphs:
            story.append(Paragraph(escape(p), body_style))
        for b in sec.bullets:
            story.append(Paragraph(f"&bull; {escape(b)}", body_style))
        if sec.table:
            data = [sec.table.headers] + sec.table.rows
            tbl = Table(data, repeatRows=1)
            tbl.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
                        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                        ("PADDING", (0, 0), (-1, -1), 5),
                    ]
                )
            )
            story.append(Spacer(1, 6))
            story.append(tbl)
            story.append(Spacer(1, 8))

    pdf.build(story)
    return buf.getvalue()


def build_xlsx_bytes(doc: DocDocument) -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill

    wb = Workbook()
    ws = wb.active
    ws.title = "Summary"
    header_fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True)

    first_table = next((s.table for s in doc.sections if s.table), None)
    if first_table:
        ws.append([_safe_cell(h) for h in first_table.headers])
        for col_idx in range(1, len(first_table.headers) + 1):
            cell = ws.cell(row=1, column=col_idx)
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="left")
        for row in first_table.rows:
            ws.append([_safe_cell(c) for c in row])
        ws.freeze_panes = "A2"
    else:
        ws.append(["Section", "Type", "Content"])
        for col_idx in range(1, 4):
            cell = ws.cell(row=1, column=col_idx)
            cell.fill = header_fill
            cell.font = header_font
        for sec in doc.sections:
            for p in sec.paragraphs:
                ws.append([_safe_cell(sec.heading), "Paragraph", _safe_cell(p)])
            for b in sec.bullets:
                ws.append([_safe_cell(sec.heading), "Bullet", _safe_cell(b)])
        ws.freeze_panes = "A2"

    for column_cells in ws.columns:
        max_len = max((len(str(c.value or "")) for c in column_cells), default=12)
        ws.column_dimensions[column_cells[0].column_letter].width = min(48, max(12, max_len + 3))

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def build_docx_bytes(doc: DocDocument) -> bytes:
    from docx import Document

    word = Document()
    word.add_heading(doc.title, level=0)
    if doc.subtitle:
        word.add_paragraph(doc.subtitle)

    for sec in doc.sections:
        word.add_heading(sec.heading, level=1)
        for p in sec.paragraphs:
            word.add_paragraph(p)
        for b in sec.bullets:
            word.add_paragraph(b, style="List Bullet")
        if sec.table:
            cols = len(sec.table.headers)
            tbl = word.add_table(rows=1, cols=cols)
            tbl.style = "Table Grid"
            for idx, h in enumerate(sec.table.headers):
                tbl.rows[0].cells[idx].text = h
            for r in sec.table.rows:
                row_cells = tbl.add_row().cells
                for idx in range(cols):
                    row_cells[idx].text = r[idx] if idx < len(r) else ""

    buf = io.BytesIO()
    word.save(buf)
    return buf.getvalue()


def build_pptx_bytes(doc: DocDocument) -> bytes:
    from pptx import Presentation
    from pptx.util import Inches, Pt

    prs = Presentation()
    title_slide = prs.slides.add_slide(prs.slide_layouts[0])
    title_slide.shapes.title.text = doc.title
    if doc.subtitle and len(title_slide.placeholders) > 1:
        title_slide.placeholders[1].text = doc.subtitle

    for sec in doc.sections[:20]:
        slide = prs.slides.add_slide(prs.slide_layouts[1])
        slide.shapes.title.text = sec.heading
        body = slide.placeholders[1].text_frame
        body.clear()
        lines = sec.paragraphs[:4] + [f"• {b}" for b in sec.bullets[:6]]
        if not lines and sec.table:
            lines = [f"{len(sec.table.rows)} rows × {len(sec.table.headers)} columns"]
        for i, line in enumerate(lines):
            para = body.paragraphs[0] if i == 0 else body.add_paragraph()
            para.text = line[:260]
            para.font.size = Pt(16)
        if sec.table and len(sec.table.headers) <= 6 and len(sec.table.rows) <= 8:
            rows = len(sec.table.rows) + 1
            cols = len(sec.table.headers)
            tbl = slide.shapes.add_table(
                rows, cols, Inches(0.6), Inches(2.2), Inches(8.8), Inches(0.45 * rows)
            ).table
            for c_idx, h in enumerate(sec.table.headers):
                tbl.cell(0, c_idx).text = h[:40]
            for r_idx, row in enumerate(sec.table.rows):
                for c_idx in range(cols):
                    tbl.cell(r_idx + 1, c_idx).text = (
                        row[c_idx][:40] if c_idx < len(row) else ""
                    )

    buf = io.BytesIO()
    prs.save(buf)
    return buf.getvalue()
