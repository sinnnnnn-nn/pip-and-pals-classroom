from docx import Document
from docx.shared import Pt, Inches, RGBColor, Mm
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.enum.section import WD_SECTION
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.enum.text import WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.enum.table import WD_ROW_HEIGHT_RULE
import copy

# ---------- palette ----------
INK = "25313B"
TEAL = "236E66"
TEAL_DARK = "1B574F"
MUTED = "66716F"
LINE = "CCC2B0"
SAGE = "EAF3EE"
SAGE_DARK = "DCEBE3"
SAND = "FBF4E7"
SAND_DARK = "F2E7D2"
CORAL = "C4684C"
WHITE = "FFFFFF"

BODY = "Arial"
SERIF = "Georgia"


def rgb(hexstr):
    return RGBColor.from_string(hexstr)


def shade(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hexcolor)
    tcPr.append(shd)


def cell_margins(cell, top=40, start=70, bottom=40, end=70):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = tcPr.first_child_found_in("w:tcMar")
    if tcMar is None:
        tcMar = OxmlElement("w:tcMar")
        tcPr.append(tcMar)
    for tag, val in (("w:top", top), ("w:start", start), ("w:bottom", bottom), ("w:end", end)):
        node = tcMar.find(qn(tag))
        if node is None:
            node = OxmlElement(tag)
            tcMar.append(node)
        node.set(qn("w:w"), str(val))
        node.set(qn("w:type"), "dxa")


def set_table_borders(table, color=LINE, size=4, inside_h=True, inside_v=False,
                      outside=True, top=False, bottom=False, left=False, right=False):
    tbl = table._tbl
    tblPr = tbl.tblPr
    borders = tblPr.first_child_found_in("w:tblBorders")
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        tblPr.append(borders)
    specs = {
        "top": (size if (outside or top) else 0),
        "left": (size if (outside or left) else 0),
        "bottom": (size if (outside or bottom) else 0),
        "right": (size if (outside or right) else 0),
        "insideH": (size if inside_h else 0),
        "insideV": (size if inside_v else 0),
    }
    for edge, sz in specs.items():
        el = borders.find(qn("w:" + edge))
        if el is None:
            el = OxmlElement("w:" + edge)
            borders.append(el)
        el.set(qn("w:val"), "single" if sz else "nil")
        el.set(qn("w:sz"), str(sz))
        el.set(qn("w:space"), "0")
        el.set(qn("w:color"), color)


def cell_border(cell, edge, color=LINE, size=4, val="single"):
    tcPr = cell._tc.get_or_add_tcPr()
    borders = tcPr.first_child_found_in("w:tcBorders")
    if borders is None:
        borders = OxmlElement("w:tcBorders")
        tcPr.append(borders)
    el = borders.find(qn("w:" + edge))
    if el is None:
        el = OxmlElement("w:" + edge)
        borders.append(el)
    el.set(qn("w:val"), val)
    el.set(qn("w:sz"), str(size))
    el.set(qn("w:space"), "0")
    el.set(qn("w:color"), color)


def no_borders(table):
    set_table_borders(table, size=0, inside_h=False, inside_v=False, outside=False)


def fixed_layout(table):
    tblPr = table._tbl.tblPr
    layout = tblPr.find(qn("w:tblLayout"))
    if layout is None:
        layout = OxmlElement("w:tblLayout")
        tblPr.append(layout)
    layout.set(qn("w:type"), "fixed")


def set_col_widths(table, widths):
    table.autofit = False
    fixed_layout(table)
    for idx, w in enumerate(widths):
        table.columns[idx].width = w
        grid = table._tbl.tblGrid.gridCol_lst[idx]
        grid.set(qn("w:w"), str(int(w.inches * 1440)))
        for row in table.rows:
            row.cells[idx].width = w


def table_indent(table, twips=0):
    tblPr = table._tbl.tblPr
    ind = OxmlElement("w:tblInd")
    ind.set(qn("w:w"), str(twips))
    ind.set(qn("w:type"), "dxa")
    tblPr.append(ind)


def row_height(row, inches, exact=False):
    row.height = Inches(inches)
    row.height_rule = WD_ROW_HEIGHT_RULE.EXACTLY if exact else WD_ROW_HEIGHT_RULE.AT_LEAST


def cant_split(row):
    trPr = row._tr.get_or_add_trPr()
    el = OxmlElement("w:cantSplit")
    trPr.append(el)


def keep_with_next(par):
    pPr = par._p.get_or_add_pPr()
    el = OxmlElement("w:keepNext")
    pPr.append(el)


def para_border(par, edge="bottom", color=LINE, size=6, space=2):
    pPr = par._p.get_or_add_pPr()
    pBdr = pPr.first_child_found_in("w:pBdr")
    if pBdr is None:
        pBdr = OxmlElement("w:pBdr")
        pPr.append(pBdr)
    el = OxmlElement("w:" + edge)
    el.set(qn("w:val"), "single")
    el.set(qn("w:sz"), str(size))
    el.set(qn("w:space"), str(space))
    el.set(qn("w:color"), color)
    pBdr.append(el)


def p(container, text="", size=9, color=INK, bold=False, italic=False,
      font=BODY, before=0, after=0, line=1.0, align=None, spacing=None,
      all_caps=False, keep=False):
    par = container.add_paragraph()
    pf = par.paragraph_format
    pf.space_before = Pt(before)
    pf.space_after = Pt(after)
    pf.line_spacing = line
    if align is not None:
        par.alignment = align
    if text:
        r = par.add_run(text)
        r.font.name = font
        r.font.size = Pt(size)
        r.font.color.rgb = rgb(color)
        r.bold = bold
        r.italic = italic
        if all_caps:
            r.font.all_caps = True
        if spacing is not None:
            rPr = r._element.get_or_add_rPr()
            sp = OxmlElement("w:spacing")
            sp.set(qn("w:val"), str(spacing))
            rPr.append(sp)
    if keep:
        keep_with_next(par)
    return par


def add_run(par, text, size=9, color=INK, bold=False, italic=False,
            font=BODY, spacing=None, all_caps=False):
    r = par.add_run(text)
    r.font.name = font
    r.font.size = Pt(size)
    r.font.color.rgb = rgb(color)
    r.bold = bold
    r.italic = italic
    if all_caps:
        r.font.all_caps = True
    if spacing is not None:
        rPr = r._element.get_or_add_rPr()
        sp = OxmlElement("w:spacing")
        sp.set(qn("w:val"), str(spacing))
        rPr.append(sp)
    return r


def label(par, text, size=7.4, color=TEAL, bold=True, spacing=10):
    return add_run(par, text, size=size, color=color, bold=bold, spacing=spacing)


def section_heading(doc, number, title, note, after=5):
    t = doc.add_table(rows=1, cols=2)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    no_borders(t)
    set_col_widths(t, [Inches(4.2), Inches(2.97)])
    row_height(t.rows[0], 0.27)
    c0, c1 = t.rows[0].cells
    for c in (c0, c1):
        cell_margins(c, 0, 0, 0, 0)
        c.vertical_alignment = WD_ALIGN_VERTICAL.BOTTOM
    par = c0.paragraphs[0]
    par.paragraph_format.space_after = Pt(0)
    label(par, number + "  ", size=8.2, color=CORAL, spacing=4)
    add_run(par, title, size=11.2, color=INK, bold=True, spacing=8)
    par2 = c1.paragraphs[0]
    par2.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    par2.paragraph_format.space_after = Pt(0)
    add_run(par2, note, size=7.4, color=MUTED, italic=True)
    keep_with_next(par)
    keep_with_next(par2)
    cell_border(c0, "bottom", color=LINE, size=6)
    cell_border(c1, "bottom", color=LINE, size=6)
    # small spacer
    sp = doc.add_paragraph()
    sp.paragraph_format.space_before = Pt(0)
    sp.paragraph_format.space_after = Pt(0)
    sp.paragraph_format.line_spacing = Pt(after)
    return t


def blank_line(cell, color=LINE, before=10, after=0, size=7):
    par = cell.add_paragraph()
    par.paragraph_format.space_before = Pt(before)
    par.paragraph_format.space_after = Pt(after)
    par.paragraph_format.line_spacing = 1.0
    usable_pt = (cell.width.inches - 0.24) * 72
    n = max(20, int(usable_pt / (size * 0.56)))
    r = par.add_run("_" * n)
    r.font.name = BODY
    r.font.size = Pt(size)
    r.font.color.rgb = rgb(color)
    return par


def frame_paragraph(cell, prefix, frame, size=7.5, color=TEAL_DARK, before=3):
    par = cell.add_paragraph()
    par.paragraph_format.space_before = Pt(before)
    par.paragraph_format.space_after = Pt(0)
    par.paragraph_format.line_spacing = 1.0
    add_run(par, prefix, size=6.8, color=CORAL, bold=True, spacing=8)
    add_run(par, frame, size=size, color=color, italic=True)
    return par


doc = Document()

# ---------- page setup ----------
sec = doc.sections[0]
sec.page_width = Mm(210)
sec.page_height = Mm(297)
sec.top_margin = Inches(0.42)
sec.bottom_margin = Inches(0.36)
sec.left_margin = Inches(0.55)
sec.right_margin = Inches(0.55)
sec.header_distance = Inches(0.25)
sec.footer_distance = Inches(0.22)

# normal style
normal = doc.styles["Normal"]
normal.font.name = BODY
normal.font.size = Pt(9)
normal.font.color.rgb = rgb(INK)
normal.paragraph_format.space_before = Pt(0)
normal.paragraph_format.space_after = Pt(0)
normal.paragraph_format.line_spacing = 1.0
rpr = normal.element.get_or_add_rPr()
rfonts = rpr.find(qn("w:rFonts"))
if rfonts is None:
    rfonts = OxmlElement("w:rFonts")
    rpr.append(rfonts)
rfonts.set(qn("w:ascii"), BODY)
rfonts.set(qn("w:hAnsi"), BODY)
rfonts.set(qn("w:cs"), BODY)

# document core properties
doc.core_properties.title = "English End-of-Term Planning Sheet"
doc.core_properties.subject = "One-page student planning sheet"
doc.core_properties.author = "Classroom resource"

# =========================================================
# HEADER
# =========================================================
# slim accent bar
accent = doc.add_table(rows=1, cols=1)
no_borders(accent)
set_col_widths(accent, [Inches(7.17)])
row_height(accent.rows[0], 0.055, exact=True)
shade(accent.rows[0].cells[0], TEAL)
cell_margins(accent.rows[0].cells[0], 0, 0, 0, 0)

p(doc, "", size=1, after=4)

head = doc.add_paragraph()
head.paragraph_format.space_before = Pt(0)
head.paragraph_format.space_after = Pt(0)
label(head, "ENGLISH  /  END-OF-TERM PLANNING", size=7.6, color=TEAL, spacing=26)

title = doc.add_paragraph()
title.paragraph_format.space_before = Pt(2)
title.paragraph_format.space_after = Pt(0)
title.paragraph_format.line_spacing = 1.0
add_run(title, "Make this term count.", size=25.5, color=INK, bold=False, font=SERIF)

sub = doc.add_paragraph()
sub.paragraph_format.space_before = Pt(2)
sub.paragraph_format.space_after = Pt(7)
add_run(sub, "A clear, honest plan for finishing well \u2014 one page, five steps, no guesswork.",
        size=9, color=MUTED, italic=False)

# name / class / term fields
meta = doc.add_table(rows=1, cols=3)
no_borders(meta)
set_col_widths(meta, [Inches(3.15), Inches(1.72), Inches(2.30)])
row_height(meta.rows[0], 0.30)
for i, (lab, hint) in enumerate([("NAME", ""), ("CLASS", ""), ("TERM / DATE", "")]):
    cell = meta.rows[0].cells[i]
    cell_margins(cell, 0, 0 if i == 0 else 90, 0, 80 if i < 2 else 0)
    par = cell.paragraphs[0]
    par.paragraph_format.space_after = Pt(1)
    label(par, lab, size=6.8, color=TEAL, spacing=18)
    line = cell.add_paragraph()
    line.paragraph_format.space_before = Pt(0)
    line.paragraph_format.space_after = Pt(0)
    r = line.add_run(" ")
    r.font.size = Pt(9)
    para_border(line, "bottom", color="A9B4AF", size=5, space=1)

p(doc, "", size=1, before=0, after=3)

# =========================================================
# 01 TARGET GRADES
# =========================================================
section_heading(doc, "01", "TARGET GRADES", "Be specific. A target you can measure.", after=4)

tgt = doc.add_table(rows=5, cols=4)
set_table_borders(tgt, color=LINE, size=4, inside_h=True, inside_v=False, outside=False)
set_col_widths(tgt, [Inches(1.42), Inches(0.68), Inches(0.72), Inches(4.35)])
# header
hdr = tgt.rows[0]
row_height(hdr, 0.235, exact=True)
cant_split(hdr)
headings = ["SUBJECT / SKILL", "NOW", "TARGET", "THE ONE CHANGE THAT WILL GET ME THERE"]
for i, text in enumerate(headings):
    cell = hdr.cells[i]
    shade(cell, INK)
    cell_margins(cell, 38, 85, 38, 60)
    cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    par = cell.paragraphs[0]
    par.paragraph_format.space_after = Pt(0)
    par.alignment = WD_ALIGN_PARAGRAPH.LEFT if i in (0, 3) else WD_ALIGN_PARAGRAPH.CENTER
    add_run(par, text, size=6.6, color=WHITE, bold=True, spacing=8)

for r in range(1, 5):
    row = tgt.rows[r]
    row_height(row, 0.285)
    cant_split(row)
    for i in range(4):
        cell = row.cells[i]
        cell_margins(cell, 40, 85, 40, 60)
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        cell_border(cell, "bottom", color=LINE, size=6)
        if i in (1, 2):
            cell.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
        # small centered writing dash in narrow grade cells
        if i in (1, 2):
            par = cell.paragraphs[0]
            add_run(par, " ", size=8)
        # subtle alternating row background
        if r % 2 == 0:
            shade(cell, "FCFAF5")

frame = doc.add_table(rows=1, cols=1)
no_borders(frame)
set_col_widths(frame, [Inches(7.17)])
row_height(frame.rows[0], 0.27, exact=True)
cell = frame.rows[0].cells[0]
shade(cell, SAGE)
cell_margins(cell, 10, 95, 10, 95)
cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
par = cell.paragraphs[0]
par.paragraph_format.space_after = Pt(0)
label(par, "FRAME IT  ", size=6.5, color=CORAL, spacing=10)
add_run(par, "My target in ", size=7.5, color=TEAL_DARK, italic=True)
add_run(par, "____________", size=7.5, color=TEAL_DARK, bold=True)
add_run(par, " is ", size=7.5, color=TEAL_DARK, italic=True)
add_run(par, "________", size=7.5, color=TEAL_DARK, bold=True)
add_run(par, ". I will get there by ", size=7.5, color=TEAL_DARK, italic=True)
add_run(par, "____________________", size=7.5, color=TEAL_DARK, bold=True)
add_run(par, ".", size=7.5, color=TEAL_DARK, italic=True)

p(doc, "", size=1, after=4)

# =========================================================
# 02 + 03 STRENGTHS / WEAKNESSES
# =========================================================
section_heading(doc, "02", "STRENGTHS  /  03  WEAKNESSES",
                "Name the skill, not the person.", after=4)

sw = doc.add_table(rows=1, cols=3)
no_borders(sw)
set_col_widths(sw, [Inches(3.51), Inches(0.15), Inches(3.51)])
row_height(sw.rows[0], 1.34)
cant_split(sw.rows[0])

for idx, (num, title, note, fill, frame_text, prefix) in enumerate([
    ("02", "STRENGTHS", "What I already do well",
     SAGE, "I\u2019m good at ____________ because ____________.", "TRY"),
    ("03", "WEAKNESSES", "Where I want to grow",
     SAND, "I find ____________ tricky because ____________.", "TRY"),
]):
    cell = sw.rows[0].cells[idx * 2]
    shade(cell, fill)
    cell_margins(cell, 110, 135, 105, 125)
    cell.vertical_alignment = WD_ALIGN_VERTICAL.TOP
    cell_border(cell, "top", color=TEAL if idx == 0 else CORAL, size=16)
    par = cell.paragraphs[0]
    par.paragraph_format.space_after = Pt(1)
    add_run(par, title, size=10.2, color=INK, bold=True, spacing=12)
    par2 = cell.add_paragraph()
    par2.paragraph_format.space_after = Pt(7)
    add_run(par2, note, size=7.4, color=MUTED, italic=True)
    for _ in range(3):
        blank_line(cell, color="BFCBC4" if idx == 0 else "D8C9AF", before=6, size=7)
    frame_paragraph(cell, prefix + "  ", frame_text, size=7.2, color=TEAL_DARK, before=8)

# spacer column stays blank
spacer = sw.rows[0].cells[1]
cell_margins(spacer, 0, 0, 0, 0)

p(doc, "", size=1, after=4)

# =========================================================
# 04 STUDY ACTION PLAN
# =========================================================
section_heading(doc, "04", "STUDY ACTION PLAN", "Small actions, repeated, beat big intentions.", after=4)

act = doc.add_table(rows=5, cols=4)
set_table_borders(act, color=LINE, size=4, inside_h=True, inside_v=False, outside=False)
set_col_widths(act, [Inches(1.43), Inches(3.52), Inches(1.54), Inches(0.68)])
hdr = act.rows[0]
row_height(hdr, 0.235, exact=True)
cant_split(hdr)
for i, text in enumerate(["FOCUS AREA", "ACTION \u2014 WHAT EXACTLY WILL I DO?", "WHEN / HOW OFTEN", "DONE"]):
    cell = hdr.cells[i]
    shade(cell, INK)
    cell_margins(cell, 38, 85, 38, 60)
    cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    par = cell.paragraphs[0]
    par.paragraph_format.space_after = Pt(0)
    par.alignment = WD_ALIGN_PARAGRAPH.LEFT if i in (0, 1, 2) else WD_ALIGN_PARAGRAPH.CENTER
    add_run(par, text, size=6.6, color=WHITE, bold=True, spacing=8)

for r in range(1, 5):
    row = act.rows[r]
    row_height(row, 0.315)
    cant_split(row)
    for i in range(4):
        cell = row.cells[i]
        cell_margins(cell, 42, 85, 42, 60)
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        cell_border(cell, "bottom", color=LINE, size=6)
        if r % 2 == 0:
            shade(cell, "FCFAF5")
        par = cell.paragraphs[0]
        if i == 3:
            par.alignment = WD_ALIGN_PARAGRAPH.CENTER
            add_run(par, "\u2610", size=12, color="9AA6A0")
        elif i == 2:
            add_run(par, " ", size=7)

# action frames
frames = doc.add_table(rows=2, cols=1)
no_borders(frames)
set_col_widths(frames, [Inches(7.17)])
row_height(frames.rows[0], 0.245, exact=True)
row_height(frames.rows[1], 0.245, exact=True)
shade(frames.rows[0].cells[0], SAND)
shade(frames.rows[1].cells[0], SAND)
for i, (prefix, text) in enumerate([
    ("TRY  ", "I will practise ____________ for ______ minutes, ______ times a week."),
    ("IF I\u2019M STUCK  ", "I will ______________________________________________________."),
]):
    cell = frames.rows[i].cells[0]
    cell_margins(cell, 8, 95, 8, 95)
    cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    par = cell.paragraphs[0]
    par.paragraph_format.space_after = Pt(0)
    label(par, prefix, size=6.4, color=CORAL, spacing=10)
    add_run(par, text, size=7.4, color=TEAL_DARK, italic=True)

p(doc, "", size=1, after=4)

# =========================================================
# 05 PERSONAL GOAL
# =========================================================
section_heading(doc, "05", "PERSONAL GOAL", "The learner you want to become.", after=4)

goal = doc.add_table(rows=1, cols=2)
no_borders(goal)
set_col_widths(goal, [Inches(4.52), Inches(2.65)])
row_height(goal.rows[0], 1.15)
cant_split(goal.rows[0])
left, right = goal.rows[0].cells
for c in (left, right):
    shade(c, SAND)
    cell_margins(c, 95, 135, 85, 125)
    c.vertical_alignment = WD_ALIGN_VERTICAL.TOP
cell_border(left, "left", color=CORAL, size=18)
cell_border(left, "top", color=SAND_DARK, size=4)
cell_border(right, "top", color=SAND_DARK, size=4)
cell_border(right, "right", color=SAND_DARK, size=4)
cell_border(left, "bottom", color=SAND_DARK, size=4)
cell_border(right, "bottom", color=SAND_DARK, size=4)

par = left.paragraphs[0]
par.paragraph_format.space_after = Pt(5)
label(par, "BY THE END OF TERM, I WILL\u2026", size=6.8, color=TEAL, spacing=18)
blank_line(left, color="CDBC9E", before=9, size=7)
blank_line(left, color="CDBC9E", before=9, size=7)
subpar = left.add_paragraph()
subpar.paragraph_format.space_before = Pt(7)
subpar.paragraph_format.space_after = Pt(1)
label(subpar, "THIS MATTERS TO ME BECAUSE\u2026", size=6.8, color=TEAL, spacing=18)
blank_line(left, color="CDBC9E", before=8, size=7)

par_r = right.paragraphs[0]
par_r.paragraph_format.space_after = Pt(4)
label(par_r, "MY FIRST SMALL STEP", size=6.8, color=CORAL, spacing=16)
blank_line(right, color="CDBC9E", before=9, size=7)
blank_line(right, color="CDBC9E", before=9, size=7)
check = right.add_paragraph()
check.paragraph_format.space_before = Pt(7)
check.paragraph_format.space_after = Pt(2)
label(check, "MY CHECK-IN PARTNER", size=6.8, color=CORAL, spacing=16)
blank_line(right, color="CDBC9E", before=8, size=7)
try_par = doc.add_paragraph()
try_par.paragraph_format.space_before = Pt(4)
try_par.paragraph_format.space_after = Pt(0)
label(try_par, "TRY  ", size=6.4, color=CORAL, spacing=10)
add_run(try_par, "I want to become someone who ______________________________________.", size=7.2, color=TEAL_DARK, italic=True)

# =========================================================
# FOOTER
# =========================================================
foot = doc.add_paragraph()
foot.paragraph_format.space_before = Pt(5)
foot.paragraph_format.space_after = Pt(0)
foot.paragraph_format.tab_stops.add_tab_stop(Inches(7.17), WD_TAB_ALIGNMENT.RIGHT)
para_border(foot, "top", color=LINE, size=4, space=4)
label(foot, "WEEKLY CHECK-IN  ", size=6.4, color=TEAL, spacing=12)
for _ in range(6):
    add_run(foot, "\u2610 ", size=7.2, color="9AA6A0")
add_run(foot, "  Review every Friday. Adjust, don\u2019t abandon.", size=6.7, color=MUTED, italic=True)
add_run(foot, "\t", size=6.7, color=MUTED)
add_run(foot, "Keep this in your English folder.", size=6.7, color=MUTED, italic=True)

# keep the final block on one page
for par in doc.paragraphs:
    pass


# ---------- normalize OOXML child order for Word compatibility ----------
from lxml import etree as _et

_ORDERS = {
    "tcPr": ["cnfStyle", "tcW", "gridSpan", "hMerge", "vMerge", "tcBorders", "shd",
             "noWrap", "tcMar", "textDirection", "tcFitText", "vAlign", "hideMark",
             "headers", "cellIns", "cellDel", "cellMerge", "tcPrChange"],
    "trPr": ["cnfStyle", "divId", "gridBefore", "gridAfter", "wBefore", "wAfter",
             "cantSplit", "trHeight", "tblHeader", "tblCellSpacing", "jc", "hidden",
             "ins", "del", "trPrChange"],
    "tblPr": ["tblStyle", "tblpPr", "tblOverlap", "bidiVisual", "tblStyleRowBandSize",
              "tblStyleColBandSize", "tblW", "jc", "tblCellSpacing", "tblInd",
              "tblBorders", "shd", "tblLayout", "tblCellMar", "tblLook", "tblCaption",
              "tblDescription", "tblPrChange"],
    "pPr": ["pStyle", "keepNext", "keepLines", "pageBreakBefore", "framePr", "widowControl",
            "numPr", "suppressLineNumbers", "pBdr", "shd", "tabs", "suppressAutoHyphens",
            "kinsoku", "wordWrap", "overflowPunct", "topLinePunct", "autoSpaceDE",
            "autoSpaceDN", "bidi", "adjustRightInd", "snapToGrid", "spacing", "ind",
            "contextualSpacing", "mirrorIndents", "suppressOverlap", "jc", "textDirection",
            "textAlignment", "textboxTightWrap", "outlineLvl", "divId", "cnfStyle", "rPr",
            "sectPr", "pPrChange"],
    "rPr": ["rStyle", "rFonts", "b", "bCs", "i", "iCs", "caps", "smallCaps", "strike",
            "dstrike", "outline", "shadow", "emboss", "imprint", "noProof", "snapToGrid",
            "vanish", "webHidden", "color", "spacing", "w", "kern", "position", "sz",
            "szCs", "highlight", "u", "effect", "bdr", "shd", "fitText", "vertAlign",
            "rtl", "cs", "em", "lang", "eastAsianLayout", "specVanish", "oMath"],
}

def _normalize(root):
    for el in root.iter():
        local = _et.QName(el).localname
        order = _ORDERS.get(local)
        if not order:
            continue
        index = {name: i for i, name in enumerate(order)}
        children = list(el)
        if not children:
            continue
        children.sort(key=lambda c: index.get(_et.QName(c).localname, len(order)))
        for c in children:
            el.remove(c)
        for c in children:
            el.append(c)

_normalize(doc.element.body)
_normalize(doc.styles.element)

doc.save("output/English_End_of_Term_Planning_Sheet.docx")
print("saved")
