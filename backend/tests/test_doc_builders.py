from __future__ import annotations

from app.services.doc_builders import DocDocument, DocSection, DocTable, build_csv_bytes


def test_build_csv_bytes_neutralizes_formula_injection() -> None:
    doc = DocDocument(
        title="Quarterly Report",
        sections=[
            DocSection(
                heading="Table",
                table=DocTable(
                    headers=["Name", "Value"],
                    rows=[["Alice", "=cmd|'/c calc'!A0"], ["Bob", "100"]],
                ),
            )
        ],
    )
    output = build_csv_bytes(doc).decode("utf-8")
    assert "'=cmd" in output
    assert "Bob,100" in output
