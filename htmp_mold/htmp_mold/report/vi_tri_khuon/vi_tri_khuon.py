import frappe
from frappe import _


def execute(filters=None):
    filters = frappe._dict(filters or {})

    columns = get_columns()
    data = get_data(filters)
    summary = get_report_summary(data)

    return columns, data, None, None, summary


def get_columns():
    return [
        {
            "label": _("Mã khuôn"),
            "fieldname": "ma_khuon",
            "fieldtype": "Link",
            "options": "Ho So Khuon",
            "width": 150,
        },
        {
            "label": _("Tên khuôn"),
            "fieldname": "ten_khuon",
            "fieldtype": "Data",
            "width": 190,
        },
        {
            "label": _("Giai đoạn"),
            "fieldname": "stage",
            "fieldtype": "Data",
            "width": 110,
        },
        {
            "label": _("Trạng thái"),
            "fieldname": "trang_thai",
            "fieldtype": "Data",
            "width": 120,
        },
        {
            "label": _("Vị trí hiện tại"),
            "fieldname": "vi_tri_khuon",
            "fieldtype": "Data",
            "width": 190,
        },
        {
            "label": _("Ngày cập nhật"),
            "fieldname": "modified",
            "fieldtype": "Datetime",
            "width": 160,
        },
    ]


def get_data(filters):
    db_filters = {}

    if filters.get("ma_khuon"):
        db_filters["name"] = filters.ma_khuon

    if filters.get("stage"):
        db_filters["stage"] = filters.stage

    if filters.get("trang_thai"):
        db_filters["trang_thai"] = filters.trang_thai

    molds = frappe.get_list(
        "Ho So Khuon",
        filters=db_filters,
        fields=[
            "name",
            "ma_khuon",
            "ten_khuon",
            "stage",
            "trang_thai",
            "vi_tri_khuon",
            "modified",
        ],
        order_by="vi_tri_khuon asc, ma_khuon asc",
        limit_page_length=10000,
    )

    location_keyword = str(
        filters.get("vi_tri_khuon") or ""
    ).strip().lower()

    only_missing_location = bool(
        filters.get("chi_hien_thieu_vi_tri")
    )

    data = []

    for mold in molds:
        location = str(
            mold.vi_tri_khuon or ""
        ).strip()

        if only_missing_location and location:
            continue

        if (
            location_keyword
            and location_keyword
            not in location.lower()
        ):
            continue

        data.append(
            {
                "ma_khuon": mold.name,
                "ten_khuon": mold.ten_khuon or "",
                "stage": mold.stage or "",
                "trang_thai": mold.trang_thai or "",
                "vi_tri_khuon": location,
                "modified": mold.modified,
            }
        )

    return data


def get_report_summary(data):
    total = len(data)

    missing_location = sum(
        1
        for row in data
        if not row.get("vi_tri_khuon")
    )

    mp_total = sum(
        1
        for row in data
        if row.get("stage") == "Khuôn MP"
    )

    new_total = sum(
        1
        for row in data
        if row.get("stage") == "Khuôn mới"
    )

    return [
        {
            "value": total,
            "label": _("Tổng số khuôn"),
            "datatype": "Int",
            "indicator": "Blue",
        },
        {
            "value": mp_total,
            "label": _("Khuôn MP"),
            "datatype": "Int",
            "indicator": "Green",
        },
        {
            "value": new_total,
            "label": _("Khuôn mới"),
            "datatype": "Int",
            "indicator": "Purple",
        },
        {
            "value": missing_location,
            "label": _("Thiếu vị trí"),
            "datatype": "Int",
            "indicator": "Red",
        },
    ]