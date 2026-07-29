import frappe
from frappe import _
from frappe.utils import add_days, cint, date_diff, getdate, nowdate


def execute(filters=None):
    filters = frappe._dict(filters or {})

    columns = get_columns()
    molds = get_molds(filters)
    data = build_report_data(molds, filters)
    report_summary = get_report_summary(data)

    return columns, data, None, None, report_summary


def get_columns():
    return [
        {
            "label": _("Mã khuôn"),
            "fieldname": "ma_khuon",
            "fieldtype": "Link",
            "options": "Ho So Khuon",
            "width": 140,
        },
        {
            "label": _("Tên khuôn"),
            "fieldname": "ten_khuon",
            "fieldtype": "Data",
            "width": 180,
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
            "width": 110,
        },
        {
            "label": _("Vị trí"),
            "fieldname": "vi_tri_khuon",
            "fieldtype": "Data",
            "width": 130,
        },
        {
            "label": _("Shot hiện tại"),
            "fieldname": "so_shot_hien_tai",
            "fieldtype": "Int",
            "width": 120,
        },
        {
            "label": _("Ngưỡng shot"),
            "fieldname": "chu_ky_bao_duong_shot",
            "fieldtype": "Int",
            "width": 120,
        },
        {
            "label": _("Shot quá hạn"),
            "fieldname": "shot_qua_han",
            "fieldtype": "Int",
            "width": 115,
        },
        {
            "label": _("BĐ gần nhất"),
            "fieldname": "ngay_bd_gan_nhat",
            "fieldtype": "Date",
            "width": 115,
        },
        {
            "label": _("Chu kỳ ngày"),
            "fieldname": "chu_ky_bao_duong_ngay",
            "fieldtype": "Int",
            "width": 105,
        },
        {
            "label": _("Hạn tiếp theo"),
            "fieldname": "han_bd_tiep_theo",
            "fieldtype": "Date",
            "width": 115,
        },
        {
            "label": _("Ngày quá hạn"),
            "fieldname": "so_ngay_qua_han",
            "fieldtype": "Int",
            "width": 110,
        },
        {
            "label": _("Lý do đến hạn"),
            "fieldname": "ly_do_den_han",
            "fieldtype": "Data",
            "width": 180,
        },
        {
            "label": _("Mức độ"),
            "fieldname": "muc_do",
            "fieldtype": "Data",
            "width": 90,
        },
    ]


def get_molds(filters):
    db_filters = {}

    if filters.get("ma_khuon"):
        db_filters["name"] = filters.ma_khuon

    if filters.get("stage"):
        db_filters["stage"] = filters.stage

    if filters.get("trang_thai"):
        db_filters["trang_thai"] = filters.trang_thai

    return frappe.get_all(
        "Ho So Khuon",
        filters=db_filters,
        fields=[
            "name",
            "ma_khuon",
            "ten_khuon",
            "stage",
            "trang_thai",
            "vi_tri_khuon",
            "so_shot_hien_tai",
            "chu_ky_bao_duong_shot",
            "ngay_bd_gan_nhat",
            "chu_ky_bao_duong_ngay",
        ],
        order_by="ma_khuon asc",
    )


def build_report_data(molds, filters):
    today = getdate(nowdate())
    rows = []

    for mold in molds:
        current_shot = cint(mold.so_shot_hien_tai)
        shot_threshold = cint(
            mold.chu_ky_bao_duong_shot
        )
        maintenance_days = cint(
            mold.chu_ky_bao_duong_ngay
        )

        last_maintenance_date = (
            getdate(mold.ngay_bd_gan_nhat)
            if mold.ngay_bd_gan_nhat
            else None
        )

        due_by_shot = (
            shot_threshold > 0
            and current_shot >= shot_threshold
        )

        shot_overdue = (
            max(current_shot - shot_threshold, 0)
            if shot_threshold > 0
            else 0
        )

        next_maintenance_date = None
        overdue_days = 0
        due_by_day = False

        if (
            last_maintenance_date
            and maintenance_days > 0
        ):
            next_maintenance_date = add_days(
                last_maintenance_date,
                maintenance_days,
            )

            elapsed_days = date_diff(
                today,
                last_maintenance_date,
            )

            due_by_day = (
                elapsed_days >= maintenance_days
            )

            if due_by_day:
                overdue_days = max(
                    date_diff(
                        today,
                        next_maintenance_date,
                    ),
                    0,
                )

        if not due_by_shot and not due_by_day:
            continue

        due_type = filters.get("loai_den_han")

        if (
            due_type == "Theo shot"
            and not due_by_shot
        ):
            continue

        if (
            due_type == "Theo ngày"
            and not due_by_day
        ):
            continue

        reasons = []

        if due_by_shot:
            reasons.append("Theo shot")

        if due_by_day:
            reasons.append("Theo ngày")

        is_overdue = (
            shot_overdue > 0
            or overdue_days > 0
        )

        rows.append(
            {
                "ma_khuon": mold.name,
                "ten_khuon": mold.ten_khuon or "",
                "stage": mold.stage or "",
                "trang_thai": mold.trang_thai or "",
                "vi_tri_khuon": (
                    mold.vi_tri_khuon or ""
                ),
                "so_shot_hien_tai": current_shot,
                "chu_ky_bao_duong_shot": (
                    shot_threshold
                ),
                "shot_qua_han": shot_overdue,
                "ngay_bd_gan_nhat": (
                    last_maintenance_date
                ),
                "chu_ky_bao_duong_ngay": (
                    maintenance_days
                ),
                "han_bd_tiep_theo": (
                    next_maintenance_date
                ),
                "so_ngay_qua_han": overdue_days,
                "ly_do_den_han": " + ".join(reasons),
                "muc_do": (
                    "Quá hạn"
                    if is_overdue
                    else "Đến hạn"
                ),
                "_due_by_shot": due_by_shot,
                "_due_by_day": due_by_day,
                "_priority": max(
                    shot_overdue,
                    overdue_days,
                ),
            }
        )

    rows.sort(
        key=lambda row: (
            row["muc_do"] == "Quá hạn",
            row["_priority"],
        ),
        reverse=True,
    )

    for row in rows:
        row.pop("_priority", None)

    return rows


def get_report_summary(data):
    total = len(data)

    due_by_shot = sum(
        1
        for row in data
        if row.get("_due_by_shot")
    )

    due_by_day = sum(
        1
        for row in data
        if row.get("_due_by_day")
    )

    overdue = sum(
        1
        for row in data
        if row.get("muc_do") == "Quá hạn"
    )

    for row in data:
        row.pop("_due_by_shot", None)
        row.pop("_due_by_day", None)

    return [
        {
            "value": total,
            "label": _("Tổng khuôn đến hạn"),
            "datatype": "Int",
            "indicator": "Orange",
        },
        {
            "value": overdue,
            "label": _("Khuôn quá hạn"),
            "datatype": "Int",
            "indicator": "Red",
        },
        {
            "value": due_by_shot,
            "label": _("Đến hạn theo shot"),
            "datatype": "Int",
            "indicator": "Blue",
        },
        {
            "value": due_by_day,
            "label": _("Đến hạn theo ngày"),
            "datatype": "Int",
            "indicator": "Purple",
        },
    ]