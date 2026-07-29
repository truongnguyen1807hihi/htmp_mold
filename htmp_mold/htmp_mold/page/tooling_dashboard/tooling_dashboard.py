from collections import Counter
import unicodedata

import frappe
from frappe import _
from frappe.utils import cint, date_diff, getdate, now_datetime, nowdate


MOLD_DOCTYPE = "Ho So Khuon"
REPAIR_DOCTYPE = "Yeu Cau Sua Khuon"
MAINTENANCE_DOCTYPE = "Phieu Bao Duong Khuon"
TRIAL_DOCTYPE = "Nhat Ky Thu Khuon"
ERROR_DOCTYPE = "Danh Muc Loi Khuon"

STAGE_MP = "Khuôn MP"
STAGE_DEVELOPMENT = "Khuôn mới"

REPAIR_STATUS_OPEN = "Đang sửa"
MAINTENANCE_STATUS_OPEN = "Đang thực hiện"

CAN_RUN = "Có thể chạy"
CANNOT_RUN = "Không thể chạy"


@frappe.whitelist()
def get_dashboard_data():
    """
    API dữ liệu cho Page tooling-dashboard.
    """
    check_read_permission(MOLD_DOCTYPE)

    molds = get_molds()

    mold_map = {
        mold.name: mold
        for mold in molds
    }

    mp_molds = [
        mold
        for mold in molds
        if clean_text(mold.stage) == STAGE_MP
    ]

    development_molds = [
        mold
        for mold in molds
        if clean_text(mold.stage) == STAGE_DEVELOPMENT
    ]

    mp_mold_names = {
        mold.name
        for mold in mp_molds
    }

    development_mold_names = {
        mold.name
        for mold in development_molds
    }

    repairs = get_repair_records(
        mp_mold_names
    )

    maintenance_records = get_maintenance_records(
        mp_mold_names
    )

    trials = get_trial_records(
        development_mold_names
    )

    return {
        "generated_at": now_datetime(),
        "mp": build_mp_data(
            mp_molds=mp_molds,
            mold_map=mold_map,
            repairs=repairs,
            maintenance_records=maintenance_records,
        ),
        "development": build_development_data(
            development_molds=development_molds,
            mold_map=mold_map,
            trials=trials,
        ),
    }


def get_molds():
    return frappe.get_list(
        MOLD_DOCTYPE,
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
        limit_page_length=10000,
    )


def get_repair_records(mp_mold_names):
    if not mp_mold_names:
        return []

    if not can_read(REPAIR_DOCTYPE):
        return []

    meta = frappe.get_meta(
        REPAIR_DOCTYPE
    )

    fields = [
        "name",
        "ma_khuon",
        "loai_loi",
        "noi_dung_loi",
        "trang_thai",
        "ngay_ghi_nhan",
        "ngay_hoan_thanh",
        "docstatus",
        "modified",
    ]

    if meta.has_field(
        "kha_nang_tiep_tuc_san_xuat"
    ):
        fields.append(
            "kha_nang_tiep_tuc_san_xuat"
        )

    return frappe.get_list(
        REPAIR_DOCTYPE,
        filters={
            "ma_khuon": [
                "in",
                list(mp_mold_names),
            ],
            "docstatus": ["<", 2],
        },
        fields=fields,
        order_by=(
            "ngay_ghi_nhan desc, "
            "modified desc"
        ),
        limit_page_length=10000,
    )


def get_maintenance_records(
    mp_mold_names,
):
    if not mp_mold_names:
        return []

    if not can_read(
        MAINTENANCE_DOCTYPE
    ):
        return []

    return frappe.get_list(
        MAINTENANCE_DOCTYPE,
        filters={
            "ma_khuon": [
                "in",
                list(mp_mold_names),
            ],
            "docstatus": ["<", 2],
        },
        fields=[
            "name",
            "ma_khuon",
            "trang_thai",
            "loai_bao_duong",
            "ngay_bat_dau",
            "ngay_hoan_thanh",
            "so_shot_thuc_hien",
            "ket_qua_tong",
            "docstatus",
            "modified",
        ],
        order_by="modified desc",
        limit_page_length=10000,
    )


def get_trial_records(
    development_mold_names,
):
    if not development_mold_names:
        return []

    if not can_read(TRIAL_DOCTYPE):
        return []

    return frappe.get_list(
        TRIAL_DOCTYPE,
        filters={
            "ma_khuon": [
                "in",
                list(
                    development_mold_names
                ),
            ],
            "docstatus": ["<", 2],
        },
        fields=[
            "name",
            "ma_khuon",
            "loai_thu_khuon",
            "trang_thai_ket_qua",
            "ngay_thu",
            "docstatus",
            "modified",
        ],
        order_by=(
            "ngay_thu desc, modified desc"
        ),
        limit_page_length=10000,
    )


def build_mp_data(
    mp_molds,
    mold_map,
    repairs,
    maintenance_records,
):
    total_tooling = len(mp_molds)

    open_repairs = [
        repair
        for repair in repairs
        if repair.docstatus == 0
        and clean_text(
            repair.trang_thai
        ) == REPAIR_STATUS_OPEN
    ]

    ng_mold_names = {
        repair.ma_khuon
        for repair in open_repairs
        if repair.ma_khuon
    }

    ng_tooling = len(ng_mold_names)

    ng_rate = (
        round(
            ng_tooling
            / total_tooling
            * 100,
            1,
        )
        if total_tooling
        else 0
    )

    repair_meta = frappe.get_meta(
        REPAIR_DOCTYPE
    )

    classification_available = (
        repair_meta.has_field(
            "kha_nang_tiep_tuc_san_xuat"
        )
    )

    ng_can_run_molds = set()
    ng_cannot_run_molds = set()

    if classification_available:
        for repair in open_repairs:
            classification = clean_text(
                repair.get(
                    "kha_nang_tiep_tuc_san_xuat"
                )
            )

            if classification == CAN_RUN:
                ng_can_run_molds.add(
                    repair.ma_khuon
                )

            elif classification == CANNOT_RUN:
                ng_cannot_run_molds.add(
                    repair.ma_khuon
                )

    maintenance_due_rows = (
        get_due_maintenance(mp_molds)
    )

    maintenance_in_progress = [
        record
        for record in maintenance_records
        if record.docstatus == 0
        and clean_text(
            record.trang_thai
        ) == MAINTENANCE_STATUS_OPEN
    ]

    missing_location = sum(
        1
        for mold in mp_molds
        if not clean_text(
            mold.vi_tri_khuon
        )
    )

    error_counter = Counter(
        repair.loai_loi
        for repair in repairs
        if repair.loai_loi
    )

    tooling_error_counter = Counter(
        repair.ma_khuon
        for repair in repairs
        if repair.ma_khuon
    )

    error_labels = get_error_labels(
        error_counter.keys()
    )

    return {
        "kpis": {
            "total_tooling": total_tooling,
            "ng_tooling": ng_tooling,
            "ng_rate": ng_rate,

            "ng_can_run": (
                len(ng_can_run_molds)
                if classification_available
                else None
            ),

            "ng_cannot_run": (
                len(ng_cannot_run_molds)
                if classification_available
                else None
            ),

            "ng_run_classification_available": (
                classification_available
            ),

            "maintenance_due": len(
                maintenance_due_rows
            ),

            "maintenance_in_progress": len(
                maintenance_in_progress
            ),

            "missing_location": (
                missing_location
            ),
        },

        "top_error_categories": [
            {
                "name": error_name,
                "label": (
                    error_labels.get(
                        error_name
                    )
                    or error_name
                ),
                "total": total,
            }
            for error_name, total
            in error_counter.most_common(10)
        ],

        "top_error_tooling": [
            {
                "ma_khuon": mold_name,
                "ten_khuon": get_mold_name(
                    mold_map.get(mold_name)
                ),
                "total": total,
            }
            for mold_name, total
            in tooling_error_counter.most_common(
                10
            )
        ],

        "open_repairs": [
            {
                "name": repair.name,
                "ma_khuon": (
                    repair.ma_khuon
                ),
                "ten_khuon": get_mold_name(
                    mold_map.get(
                        repair.ma_khuon
                    )
                ),
                "loai_loi": (
                    repair.loai_loi or ""
                ),
                "loai_loi_label": (
                    error_labels.get(
                        repair.loai_loi
                    )
                    or repair.loai_loi
                    or ""
                ),
                "noi_dung_loi": (
                    repair.noi_dung_loi
                    or ""
                ),
                "ngay_ghi_nhan": (
                    repair.ngay_ghi_nhan
                ),
                "trang_thai": (
                    repair.trang_thai
                    or ""
                ),
                "kha_nang_tiep_tuc_san_xuat": (
                    repair.get(
                        "kha_nang_tiep_tuc_san_xuat"
                    )
                    or ""
                ),
            }
            for repair in open_repairs[:10]
        ],
    }


def build_development_data(
    development_molds,
    mold_map,
    trials,
):
    trial_counter = Counter(
        trial.ma_khuon
        for trial in trials
        if trial.ma_khuon
    )

    return {
        "kpis": {
            "total_tooling": len(
                development_molds
            ),

            # Hiện chưa có ngày kế hoạch
            # và ngày hoàn thành thực tế.
            "on_time_total": None,
            "on_time_rate": None,
            "delay_total": None,
            "delay_rate": None,
            "schedule_available": False,
        },

        "top_trial_tooling": [
            {
                "ma_khuon": mold_name,
                "ten_khuon": get_mold_name(
                    mold_map.get(mold_name)
                ),
                "total": total,
            }
            for mold_name, total
            in trial_counter.most_common(10)
        ],

        "delayed_tooling": [],
    }


def get_due_maintenance(molds):
    today = getdate(nowdate())
    rows = []

    for mold in molds:
        current_shot = cint(
            mold.so_shot_hien_tai
        )

        shot_threshold = cint(
            mold.chu_ky_bao_duong_shot
        )

        maintenance_days = cint(
            mold.chu_ky_bao_duong_ngay
        )

        due_by_shot = (
            shot_threshold > 0
            and current_shot
            >= shot_threshold
        )

        shot_overdue = (
            max(
                current_shot
                - shot_threshold,
                0,
            )
            if shot_threshold > 0
            else 0
        )

        due_by_day = False
        overdue_days = 0

        if (
            mold.ngay_bd_gan_nhat
            and maintenance_days > 0
        ):
            last_date = getdate(
                mold.ngay_bd_gan_nhat
            )

            elapsed_days = date_diff(
                today,
                last_date,
            )

            due_by_day = (
                elapsed_days
                >= maintenance_days
            )

            overdue_days = (
                max(
                    elapsed_days
                    - maintenance_days,
                    0,
                )
                if due_by_day
                else 0
            )

        if not due_by_shot and not due_by_day:
            continue

        rows.append(
            {
                "name": mold.name,
                "ma_khuon": (
                    mold.ma_khuon
                    or mold.name
                ),
                "ten_khuon": (
                    mold.ten_khuon or ""
                ),
                "due_by_shot": (
                    due_by_shot
                ),
                "due_by_day": (
                    due_by_day
                ),
                "shot_overdue": (
                    shot_overdue
                ),
                "overdue_days": (
                    overdue_days
                ),
            }
        )

    return rows


def get_error_labels(error_names):
    error_names = [
        name
        for name in error_names
        if name
    ]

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
            "name": [
                "in",
                error_names,
            ],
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


def get_mold_name(mold):
    if not mold:
        return ""

    return mold.ten_khuon or ""


def clean_text(value):
    return str(value or "").strip()


def normalize_text(value):
    normalized = unicodedata.normalize(
        "NFD",
        clean_text(value).lower(),
    )

    normalized = "".join(
        character
        for character in normalized
        if unicodedata.category(
            character
        ) != "Mn"
    )

    return normalized.replace(
        "đ",
        "d",
    )


def can_read(doctype):
    if not frappe.db.exists(
        "DocType",
        doctype,
    ):
        return False

    return bool(
        frappe.has_permission(
            doctype,
            ptype="read",
        )
    )


def check_read_permission(doctype):
    if can_read(doctype):
        return

    frappe.throw(
        _(
            "Bạn không có quyền xem dữ liệu {0}."
        ).format(doctype),
        frappe.PermissionError,
    )