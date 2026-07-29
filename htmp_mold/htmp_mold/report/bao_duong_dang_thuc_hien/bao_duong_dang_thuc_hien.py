import frappe
from frappe import _
from frappe.utils import date_diff, getdate, nowdate


MAINTENANCE_DOCTYPE = "Phieu Bao Duong Khuon"
MOLD_DOCTYPE = "Ho So Khuon"


def execute(filters=None):
    filters = frappe._dict(filters or {})

    columns = get_columns()
    data = get_data(filters)
    summary = get_report_summary(data)

    return columns, data, None, None, summary


def get_columns():
    return [
        {
            "label": _("Phiếu bảo dưỡng"),
            "fieldname": "phieu_bao_duong",
            "fieldtype": "Link",
            "options": MAINTENANCE_DOCTYPE,
            "width": 160,
        },
        {
            "label": _("Mã khuôn"),
            "fieldname": "ma_khuon",
            "fieldtype": "Link",
            "options": MOLD_DOCTYPE,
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
            "label": _("Loại bảo dưỡng"),
            "fieldname": "loai_bao_duong",
            "fieldtype": "Data",
            "width": 150,
        },
        {
            "label": _("Ngày bắt đầu"),
            "fieldname": "ngay_bat_dau",
            "fieldtype": "Date",
            "width": 120,
        },
        {
            "label": _("Số ngày thực hiện"),
            "fieldname": "so_ngay_thuc_hien",
            "fieldtype": "Int",
            "width": 135,
        },
        {
            "label": _("Người thực hiện"),
            "fieldname": "nguoi_thuc_hien",
            "fieldtype": "Data",
            "width": 160,
        },
        {
            "label": _("Số shot thực hiện"),
            "fieldname": "so_shot_thuc_hien",
            "fieldtype": "Int",
            "width": 135,
        },
        {
            "label": _("Kết quả hiện tại"),
            "fieldname": "ket_qua_tong",
            "fieldtype": "Data",
            "width": 135,
        },
        {
            "label": _("Vị trí khuôn"),
            "fieldname": "vi_tri_khuon",
            "fieldtype": "Data",
            "width": 160,
        },
        {
            "label": _("Trạng thái"),
            "fieldname": "trang_thai",
            "fieldtype": "Data",
            "width": 130,
        },
    ]


def get_data(filters):
    db_filters = {
        "docstatus": 0,
        "trang_thai": ["in", ["Mở", "Đang thực hiện"]],
    }

    if filters.get("ma_khuon"):
        db_filters["ma_khuon"] = filters.ma_khuon

    if filters.get("loai_bao_duong"):
        db_filters["loai_bao_duong"] = filters.loai_bao_duong

    if filters.get("nguoi_thuc_hien"):
        db_filters["nguoi_thuc_hien"] = [
            "like",
            f"%{filters.nguoi_thuc_hien}%",
        ]

    records = frappe.get_list(
        MAINTENANCE_DOCTYPE,
        filters=db_filters,
        fields=[
            "name",
            "ma_khuon",
            "loai_bao_duong",
            "ngay_bat_dau",
            "nguoi_thuc_hien",
            "so_shot_thuc_hien",
            "ket_qua_tong",
            "trang_thai",
            "modified",
        ],
        order_by="ngay_bat_dau asc, modified asc",
        limit_page_length=10000,
    )

    if not records:
        return []

    mold_names = list({
        row.ma_khuon
        for row in records
        if row.ma_khuon
    })

    mold_map = get_mold_map(mold_names)
    today = getdate(nowdate())
    data = []

    for record in records:
        mold = mold_map.get(
            record.ma_khuon,
            frappe._dict(),
        )

        stage = mold.get("stage") or ""

        if filters.get("stage") and stage != filters.stage:
            continue

        start_date = (
            getdate(record.ngay_bat_dau)
            if record.ngay_bat_dau
            else today
        )

        days_open = max(
            date_diff(today, start_date),
            0,
        )

        data.append({
            "phieu_bao_duong": record.name,
            "ma_khuon": record.ma_khuon,
            "ten_khuon": mold.get("ten_khuon") or "",
            "stage": stage,
            "loai_bao_duong": record.loai_bao_duong or "",
            "ngay_bat_dau": record.ngay_bat_dau,
            "so_ngay_thuc_hien": days_open,
            "nguoi_thuc_hien": record.nguoi_thuc_hien or "",
            "so_shot_thuc_hien": record.so_shot_thuc_hien or 0,
            "ket_qua_tong": record.ket_qua_tong or "",
            "vi_tri_khuon": mold.get("vi_tri_khuon") or "",
            "trang_thai": record.trang_thai or "",
        })

    data.sort(
        key=lambda row: row.get("so_ngay_thuc_hien", 0),
        reverse=True,
    )

    return data


def get_mold_map(mold_names):
    if not mold_names:
        return {}

    rows = frappe.get_all(
        MOLD_DOCTYPE,
        filters={
            "name": ["in", mold_names],
        },
        fields=[
            "name",
            "ten_khuon",
            "stage",
            "vi_tri_khuon",
        ],
    )

    return {
        row.name: row
        for row in rows
    }


def get_report_summary(data):
    total = len(data)

    tracking = sum(
        1
        for row in data
        if row.get("ket_qua_tong") == "Theo dõi"
    )

    over_three_days = sum(
        1
        for row in data
        if row.get("so_ngay_thuc_hien", 0) >= 3
    )

    oldest = max(
        [
            row.get("so_ngay_thuc_hien", 0)
            for row in data
        ],
        default=0,
    )

    return [
        {
            "value": total,
            "label": _("Đang bảo dưỡng"),
            "datatype": "Int",
            "indicator": "Orange",
        },
        {
            "value": tracking,
            "label": _("Kết quả theo dõi"),
            "datatype": "Int",
            "indicator": "Red",
        },
        {
            "value": over_three_days,
            "label": _("Từ 3 ngày trở lên"),
            "datatype": "Int",
            "indicator": "Red",
        },
        {
            "value": oldest,
            "label": _("Lâu nhất"),
            "datatype": "Int",
            "indicator": "Purple",
        },
    ]