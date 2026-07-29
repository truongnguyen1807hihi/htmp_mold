# Copyright (c) 2026, tuonglm and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import (
    add_days,
    cint,
    date_diff,
    flt,
    get_datetime,
    getdate,
    nowdate,
)


TRIAL_DOCTYPE = "Nhat Ky Thu Khuon"
REPAIR_DOCTYPE = "Yeu Cau Sua Khuon"
MAINTENANCE_DOCTYPE = "Phieu Bao Duong Khuon"

MOLD_LINK_FIELD = "ma_khuon"

STAGE_KHUON_MOI = "Khuôn mới"
STAGE_KHUON_MP = "Khuôn MP"

TRIAL_STAGES = (
    "T0",
    "T1",
    "T2",
    "T3",
    "LPP",
    "FAT",
    "SAT",
)


class HoSoKhuon(Document):
    def validate(self):
        """
        Kiểm tra kế hoạch và xử lý chuyển giai đoạn khuôn.
        """
        self._kiem_tra_ngay_ke_hoach()
        self._xu_ly_chuyen_giai_doan()

    def _kiem_tra_ngay_ke_hoach(self):
        """
        Ngày dự kiến hoàn thành không được nhỏ hơn
        ngày dự kiến bắt đầu.
        """
        if (
            not self.ngay_du_kien_bat_dau
            or not self.ngay_du_kien_hoan_thanh
        ):
            return

        if getdate(self.ngay_du_kien_bat_dau) <= getdate(
            self.ngay_du_kien_hoan_thanh
        ):
            return

        frappe.throw(
            "Ngày dự kiến hoàn thành không được "
            "nhỏ hơn Ngày dự kiến bắt đầu."
        )

    def _xu_ly_chuyen_giai_doan(self):
        """
        - Khuôn mới -> Khuôn MP:
          tự ghi ngày hoàn thành thực tế lần đầu.
        - Khuôn MP -> Khuôn mới:
          không cho chuyển ngược.
        - Save lại Khuôn MP:
          giữ nguyên ngày hoàn thành thực tế cũ.
        """
        old_doc = self.get_doc_before_save()

        if not old_doc:
            return

        old_stage = str(old_doc.stage or "").strip()
        new_stage = str(self.stage or "").strip()

        if old_stage == new_stage:
            return

        if (
            old_stage == STAGE_KHUON_MP
            and new_stage == STAGE_KHUON_MOI
        ):
            frappe.throw(
                "Khuôn đã chuyển sang Khuôn MP, "
                "không được chuyển ngược về Khuôn mới."
            )

        if (
            old_stage == STAGE_KHUON_MOI
            and new_stage == STAGE_KHUON_MP
            and not self.ngay_hoan_thanh_thuc_te
        ):
            self.ngay_hoan_thanh_thuc_te = nowdate()


@frappe.whitelist()
def get_overview_data(name=None):
    """
    API trả dữ liệu dashboard của Hồ Sơ Khuôn.
    """
    if not name:
        frappe.throw("Thiếu tên Hồ Sơ Khuôn.")

    if str(name).startswith("new-"):
        frappe.throw(
            "Vui lòng lưu Hồ Sơ Khuôn trước khi xem bảng điều khiển."
        )

    if not frappe.db.exists("Ho So Khuon", name):
        frappe.throw(f"Không tìm thấy Hồ Sơ Khuôn: {name}")

    doc = frappe.get_doc("Ho So Khuon", name)
    doc.check_permission("read")

    return {
        "mold": {
            "name": doc.name,
            "ma_khuon": doc.ma_khuon or doc.name,
            "ten_khuon": doc.ten_khuon or "",
            "stage": doc.stage or "",
            "trang_thai": doc.trang_thai or "",
            "vi_tri_khuon": doc.vi_tri_khuon or "",
        },
        "shot": get_shot_data(doc),
        "trial": get_trial_data(doc.name),
        "repair": get_repair_data(doc.name),
        "maintenance": get_maintenance_data(doc.name, doc),
    }


def get_shot_data(doc):
    """
    Tính hạn bảo dưỡng theo hai điều kiện độc lập:
    - Shot sau bảo dưỡng đạt ngưỡng shot.
    - Số ngày từ lần bảo dưỡng gần nhất đạt chu kỳ ngày.
    """
    current_shot = cint(doc.so_shot_hien_tai)
    total_shot = cint(doc.tong_so_shot)
    shot_threshold = cint(doc.chu_ky_bao_duong_shot)
    day_threshold = cint(doc.chu_ky_bao_duong_ngay)

    shot_percent = 0.0

    if shot_threshold > 0:
        shot_percent = flt(
            current_shot / shot_threshold * 100,
            1,
        )

    shot_due = (
        shot_threshold > 0
        and current_shot >= shot_threshold
    )

    shot_warning = (
        shot_threshold > 0
        and 80 <= shot_percent < 100
    )

    last_maintenance_date = (
        getdate(doc.ngay_bd_gan_nhat)
        if doc.ngay_bd_gan_nhat
        else None
    )

    today_date = getdate(nowdate())
    next_maintenance_date = None
    elapsed_days = None
    remaining_days = None
    overdue_days = 0
    day_due = False
    day_warning = False

    if last_maintenance_date and day_threshold > 0:
        next_maintenance_date = add_days(
            last_maintenance_date,
            day_threshold,
        )

        elapsed_days = max(
            date_diff(today_date, last_maintenance_date),
            0,
        )

        day_due = today_date >= getdate(next_maintenance_date)

        remaining_days = max(
            date_diff(next_maintenance_date, today_date),
            0,
        )

        overdue_days = max(
            date_diff(today_date, next_maintenance_date),
            0,
        )

        warning_days = max(
            cint(day_threshold * 0.2),
            1,
        )

        day_warning = (
            not day_due
            and remaining_days <= warning_days
        )

    is_due = shot_due or day_due

    if is_due:
        status_key = "overdue"
        status_text = "Đã đến hạn bảo dưỡng"
    elif shot_warning or day_warning:
        status_key = "warning"
        status_text = "Sắp đến hạn bảo dưỡng"
    else:
        status_key = "safe"
        status_text = "Chưa đến hạn bảo dưỡng"

    return {
        "current": current_shot,
        "total": total_shot,
        "max": shot_threshold,
        "shot_threshold": shot_threshold,
        "percent": shot_percent,
        "bar_percent": min(
            max(shot_percent, 0),
            100,
        ),
        "remaining": (
            max(shot_threshold - current_shot, 0)
            if shot_threshold > 0
            else None
        ),
        "overdue_shots": (
            max(current_shot - shot_threshold, 0)
            if shot_threshold > 0
            else 0
        ),
        "shot_due": shot_due,
        "day_threshold": day_threshold,
        "last_maintenance_date": last_maintenance_date,
        "next_maintenance_date": next_maintenance_date,
        "elapsed_days": elapsed_days,
        "remaining_days": remaining_days,
        "overdue_days": overdue_days,
        "day_due": day_due,
        "is_due": is_due,
        "status_key": status_key,
        "status_text": status_text,
        "is_default_threshold": False,
    }


def get_trial_data(mold_name):
    """
    Giữ dữ liệu Nhật Ký Thử Khuôn hiện tại để không làm hỏng dashboard cũ.
    Phần này chưa mở rộng thêm trong slice hiện tại.
    """
    permissions = get_doctype_permissions(TRIAL_DOCTYPE)

    result = {
        **permissions,
        "count": 0,
        "latest": None,
        "stages": {},
        "error": None,
    }

    if not permissions["exists"] or not permissions["can_read"]:
        return result

    filters = {
        MOLD_LINK_FIELD: mold_name,
    }

    try:
        rows = frappe.get_list(
            TRIAL_DOCTYPE,
            filters=filters,
            fields=[
                "name",
                "ma_khuon",
                "loai_thu_khuon",
                "ngay_thu",
                "nguoi_thu",
                "trang_thai_ket_qua",
                "creation",
                "modified",
            ],
            order_by="ngay_thu desc, modified desc",
            limit_page_length=500,
        )

        stages = {}

        for row in rows:
            stage = row.get("loai_thu_khuon")

            if stage in TRIAL_STAGES and stage not in stages:
                stages[stage] = row

        result.update({
            "count": frappe.db.count(
                TRIAL_DOCTYPE,
                filters=filters,
            ),
            "latest": rows[0] if rows else None,
            "stages": stages,
        })

    except Exception:
        frappe.log_error(
            frappe.get_traceback(),
            "Ho So Khuon - Lỗi tải thử khuôn",
        )
        result["error"] = "Không thể tải dữ liệu thử khuôn."

    return result


def get_repair_data(mold_name):
    """
    Trả lịch sử sửa chữa và phiếu sửa Draft đang mở.
    """
    permissions = get_doctype_permissions(REPAIR_DOCTYPE)

    result = {
        **permissions,
        "count": 0,
        "open_count": 0,
        "latest": None,
        "open_latest": None,
        "error": None,
    }

    if not permissions["exists"] or not permissions["can_read"]:
        return result

    filters = {
        MOLD_LINK_FIELD: mold_name,
    }

    fields = [
        "name",
        "ma_khuon",
        "ngay_ghi_nhan",
        "nguoi_ghi_nhan",
        "loai_loi",
        "noi_dung_loi",
        "anh_dinh_kem",
        "phuong_an_sua",
        "trang_thai",
        "ngay_hoan_thanh",
        "docstatus",
        "creation",
        "modified",
    ]

    try:
        latest_rows = frappe.get_list(
            REPAIR_DOCTYPE,
            filters=filters,
            fields=fields,
            order_by="ngay_ghi_nhan desc, modified desc",
            limit_page_length=1,
        )

        open_filters = {
            MOLD_LINK_FIELD: mold_name,
            "docstatus": 0,
            "trang_thai": "Đang sửa",
        }

        open_rows = frappe.get_list(
            REPAIR_DOCTYPE,
            filters=open_filters,
            fields=fields,
            order_by="ngay_ghi_nhan desc, modified desc",
            limit_page_length=1,
        )

        result.update({
            "count": frappe.db.count(
                REPAIR_DOCTYPE,
                filters=filters,
            ),
            "open_count": frappe.db.count(
                REPAIR_DOCTYPE,
                filters=open_filters,
            ),
            "latest": latest_rows[0] if latest_rows else None,
            "open_latest": open_rows[0] if open_rows else None,
        })

    except Exception:
        frappe.log_error(
            frappe.get_traceback(),
            "Ho So Khuon - Lỗi tải sửa khuôn",
        )
        result["error"] = "Không thể tải dữ liệu sửa khuôn."

    return result


def get_maintenance_data(mold_name, mold_doc):
    """
    Trả lịch sử bảo dưỡng đã Submit và phiếu Draft đang thực hiện.
    """
    permissions = get_doctype_permissions(MAINTENANCE_DOCTYPE)

    result = {
        **permissions,
        "count": 0,
        "open_count": 0,
        "latest": None,
        "open_latest": None,
        "error": None,
        "ngay_bd_gan_nhat": mold_doc.ngay_bd_gan_nhat,
        "han_bd_tiep_theo": calculate_next_maintenance_date(
            mold_doc.ngay_bd_gan_nhat,
            mold_doc.chu_ky_bao_duong_ngay,
        ),
    }

    if not permissions["exists"] or not permissions["can_read"]:
        return result

    fields = [
        "name",
        "ma_khuon",
        "so_shot_thuc_hien",
        "loai_bao_duong",
        "trang_thai",
        "nguoi_thuc_hien",
        "ngay_bat_dau",
        "ngay_hoan_thanh",
        "ket_qua_tong",
        "ghi_chu",
        "docstatus",
        "creation",
        "modified",
    ]

    try:
        completed_filters = {
            MOLD_LINK_FIELD: mold_name,
            "docstatus": 1,
        }

        completed_rows = frappe.get_list(
            MAINTENANCE_DOCTYPE,
            filters=completed_filters,
            fields=fields,
            order_by="ngay_hoan_thanh desc, modified desc",
            limit_page_length=1,
        )

        open_filters = {
            MOLD_LINK_FIELD: mold_name,
            "docstatus": 0,
            "trang_thai": "Đang thực hiện",
        }

        open_rows = frappe.get_list(
            MAINTENANCE_DOCTYPE,
            filters=open_filters,
            fields=fields,
            order_by="ngay_bat_dau desc, modified desc",
            limit_page_length=1,
        )

        latest = (
            normalize_maintenance_row(completed_rows[0])
            if completed_rows
            else None
        )

        open_latest = (
            normalize_maintenance_row(open_rows[0])
            if open_rows
            else None
        )

        result.update({
            "count": frappe.db.count(
                MAINTENANCE_DOCTYPE,
                filters=completed_filters,
            ),
            "open_count": frappe.db.count(
                MAINTENANCE_DOCTYPE,
                filters=open_filters,
            ),
            "latest": latest,
            "open_latest": open_latest,
        })

    except Exception:
        frappe.log_error(
            frappe.get_traceback(),
            "Ho So Khuon - Lỗi tải bảo dưỡng",
        )
        result["error"] = "Không thể tải dữ liệu bảo dưỡng."

    return result


def normalize_maintenance_row(row):
    """
    Giữ key ngay_thuc_hien để client dashboard cũ vẫn đọc được.
    """
    normalized = dict(row)

    normalized["ngay_thuc_hien"] = (
        normalized.get("ngay_hoan_thanh")
        or normalized.get("ngay_bat_dau")
        or normalized.get("creation")
    )

    return normalized


def calculate_next_maintenance_date(
    last_maintenance_date,
    maintenance_cycle_days,
):
    """
    Tính hạn bảo dưỡng tiếp theo, không phụ thuộc field lưu sẵn.
    """
    cycle_days = cint(maintenance_cycle_days)

    if not last_maintenance_date or cycle_days <= 0:
        return None

    return add_days(
        getdate(last_maintenance_date),
        cycle_days,
    )


def maintenance_sort_key(row):
    """
    Giữ helper này để tương thích nếu client/server cũ còn gọi.
    """
    value = (
        row.get("ngay_hoan_thanh")
        or row.get("ngay_bat_dau")
        or row.get("ngay_thuc_hien")
        or row.get("modified")
        or row.get("creation")
        or "1900-01-01"
    )

    return get_datetime(value)


def get_doctype_permissions(doctype):
    """
    Kiểm tra tồn tại và quyền của người dùng.
    """
    exists = bool(
        frappe.db.exists(
            "DocType",
            doctype,
        )
    )

    if not exists:
        return {
            "exists": False,
            "can_read": False,
            "can_create": False,
        }

    return {
        "exists": True,
        "can_read": bool(
            frappe.has_permission(
                doctype,
                ptype="read",
            )
        ),
        "can_create": bool(
            frappe.has_permission(
                doctype,
                ptype="create",
            )
        ),
    }