import frappe
from frappe import _
from frappe.utils import date_diff, getdate, nowdate


REPAIR_DOCTYPE = "Yeu Cau Sua Khuon"
MOLD_DOCTYPE = "Ho So Khuon"
ERROR_DOCTYPE = "Danh Muc Loi Khuon"

TRANG_THAI_DANG_SUA = "Đang sửa"
CO_THE_CHAY = "Có thể chạy"
KHONG_THE_CHAY = "Không thể chạy"


def execute(filters=None):
    filters = frappe._dict(filters or {})

    check_permission()

    columns = get_columns()
    data = get_data(filters)
    summary = get_report_summary(data)

    return columns, data, None, None, summary


def get_columns():
    return [
        {
            "label": _("Phiếu sửa"),
            "fieldname": "phieu_sua",
            "fieldtype": "Link",
            "options": REPAIR_DOCTYPE,
            "width": 140,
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
            "width": 100,
        },
        {
            "label": _("Loại lỗi"),
            "fieldname": "ten_loi",
            "fieldtype": "Data",
            "width": 170,
        },
        {
            "label": _("Nội dung lỗi"),
            "fieldname": "noi_dung_loi",
            "fieldtype": "Data",
            "width": 240,
        },
        {
            "label": _("Khả năng chạy"),
            "fieldname": "kha_nang_tiep_tuc_san_xuat",
            "fieldtype": "Data",
            "width": 145,
        },
        {
            "label": _("Ngày ghi nhận"),
            "fieldname": "ngay_ghi_nhan",
            "fieldtype": "Date",
            "width": 120,
        },
        {
            "label": _("Số ngày đang sửa"),
            "fieldname": "so_ngay_dang_sua",
            "fieldtype": "Int",
            "width": 125,
        },
        {
            "label": _("Người ghi nhận"),
            "fieldname": "nguoi_ghi_nhan",
            "fieldtype": "Link",
            "options": "Employee",
            "width": 150,
        },
        {
            "label": _("Vị trí khuôn"),
            "fieldname": "vi_tri_khuon",
            "fieldtype": "Data",
            "width": 145,
        },
        {
            "label": _("Trạng thái"),
            "fieldname": "trang_thai",
            "fieldtype": "Data",
            "width": 110,
        },
    ]


def get_data(filters):
    repair_meta = frappe.get_meta(REPAIR_DOCTYPE)

    fields = [
        "name",
        "ma_khuon",
        "loai_loi",
        "noi_dung_loi",
        "ngay_ghi_nhan",
        "nguoi_ghi_nhan",
        "trang_thai",
        "docstatus",
        "modified",
    ]

    has_run_classification = repair_meta.has_field(
        "kha_nang_tiep_tuc_san_xuat"
    )

    if has_run_classification:
        fields.append(
            "kha_nang_tiep_tuc_san_xuat"
        )

    db_filters = {
        "docstatus": 0,
        "trang_thai": TRANG_THAI_DANG_SUA,
    }

    if filters.get("ma_khuon"):
        db_filters["ma_khuon"] = filters.ma_khuon

    if filters.get("loai_loi"):
        db_filters["loai_loi"] = filters.loai_loi

    if filters.get("nguoi_ghi_nhan"):
        db_filters["nguoi_ghi_nhan"] = (
            filters.nguoi_ghi_nhan
        )

    if (
        has_run_classification
        and filters.get(
            "kha_nang_tiep_tuc_san_xuat"
        )
    ):
        db_filters[
            "kha_nang_tiep_tuc_san_xuat"
        ] = filters.kha_nang_tiep_tuc_san_xuat

    repairs = frappe.get_list(
        REPAIR_DOCTYPE,
        filters=db_filters,
        fields=fields,
        order_by=(
            "ngay_ghi_nhan asc, modified asc"
        ),
        limit_page_length=10000,
    )

    if not repairs:
        return []

    mold_names = list({
        row.ma_khuon
        for row in repairs
        if row.ma_khuon
    })

    error_names = list({
        row.loai_loi
        for row in repairs
        if row.loai_loi
    })

    mold_map = get_mold_map(mold_names)
    error_map = get_error_map(error_names)

    today = getdate(nowdate())
    data = []

    for repair in repairs:
        mold = mold_map.get(
            repair.ma_khuon,
            frappe._dict(),
        )

        stage = mold.get("stage") or ""

        if (
            filters.get("stage")
            and stage != filters.stage
        ):
            continue

        location = (
            mold.get("vi_tri_khuon") or ""
        ).strip()

        location_filter = str(
            filters.get("vi_tri_khuon") or ""
        ).strip().lower()

        if (
            location_filter
            and location_filter
            not in location.lower()
        ):
            continue

        repair_date = (
            getdate(repair.ngay_ghi_nhan)
            if repair.ngay_ghi_nhan
            else today
        )

        days_open = max(
            date_diff(today, repair_date),
            0,
        )

        classification = (
            repair.get(
                "kha_nang_tiep_tuc_san_xuat"
            )
            if has_run_classification
            else ""
        )

        data.append(
            {
                "phieu_sua": repair.name,
                "ma_khuon": repair.ma_khuon,
                "ten_khuon": (
                    mold.get("ten_khuon") or ""
                ),
                "stage": stage,
                "loai_loi": repair.loai_loi,
                "ten_loi": (
                    error_map.get(
                        repair.loai_loi
                    )
                    or repair.loai_loi
                    or ""
                ),
                "noi_dung_loi": (
                    repair.noi_dung_loi or ""
                ),
                "kha_nang_tiep_tuc_san_xuat": (
                    classification or ""
                ),
                "ngay_ghi_nhan": (
                    repair.ngay_ghi_nhan
                ),
                "so_ngay_dang_sua": days_open,
                "nguoi_ghi_nhan": (
                    repair.nguoi_ghi_nhan
                ),
                "vi_tri_khuon": location,
                "trang_thai": (
                    repair.trang_thai or ""
                ),
            }
        )

    data.sort(
        key=lambda row: (
            row.get("so_ngay_dang_sua", 0),
            row.get("ngay_ghi_nhan") or "",
        ),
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
            "ma_khuon",
            "ten_khuon",
            "stage",
            "trang_thai",
            "vi_tri_khuon",
        ],
    )

    return {
        row.name: row
        for row in rows
    }


def get_error_map(error_names):
    if not error_names:
        return {}

    if not frappe.db.exists(
        "DocType",
        ERROR_DOCTYPE,
    ):
        return {}

    rows = frappe.get_all(
        ERROR_DOCTYPE,
        filters={
            "name": ["in", error_names],
        },
        fields=[
            "name",
            "ten_loi",
        ],
    )

    return {
        row.name: row.ten_loi
        for row in rows
    }


def get_report_summary(data):
    total_repairs = len(data)

    total_molds = len({
        row.get("ma_khuon")
        for row in data
        if row.get("ma_khuon")
    })

    can_run = sum(
        1
        for row in data
        if row.get(
            "kha_nang_tiep_tuc_san_xuat"
        ) == CO_THE_CHAY
    )

    cannot_run = sum(
        1
        for row in data
        if row.get(
            "kha_nang_tiep_tuc_san_xuat"
        ) == KHONG_THE_CHAY
    )

    oldest_days = max(
        [
            row.get(
                "so_ngay_dang_sua",
                0,
            )
            for row in data
        ],
        default=0,
    )

    return [
        {
            "value": total_repairs,
            "label": _("Phiếu đang sửa"),
            "datatype": "Int",
            "indicator": "Red",
        },
        {
            "value": total_molds,
            "label": _("Số khuôn đang sửa"),
            "datatype": "Int",
            "indicator": "Orange",
        },
        {
            "value": can_run,
            "label": _("Có thể chạy"),
            "datatype": "Int",
            "indicator": "Blue",
        },
        {
            "value": cannot_run,
            "label": _("Không thể chạy"),
            "datatype": "Int",
            "indicator": "Red",
        },
        {
            "value": oldest_days,
            "label": _("Lâu nhất"),
            "datatype": "Int",
            "indicator": "Purple",
        },
    ]


def check_permission():
    if frappe.has_permission(
        REPAIR_DOCTYPE,
        ptype="read",
    ):
        return

    frappe.throw(
        _(
            "Bạn không có quyền xem "
            "Yêu Cầu Sửa Khuôn."
        ),
        frappe.PermissionError,
    )