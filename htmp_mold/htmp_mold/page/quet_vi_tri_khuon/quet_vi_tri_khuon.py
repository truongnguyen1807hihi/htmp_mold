import frappe
from frappe.utils import now_datetime


MOLD_DOCTYPE = "Ho So Khuon"
LOCATION_DOCTYPE = "Danh Muc Vi Tri Khuon"
LOCATION_LOG_DOCTYPE = "Nhat Ky Vi Tri Khuon"


def clean_scan_value(value):
    return str(value or "").strip()


def get_mold_document(scan_value):
    value = clean_scan_value(scan_value)

    if not value:
        frappe.throw("Chưa nhận được mã khuôn.")

    meta = frappe.get_meta(MOLD_DOCTYPE)
    candidates = [value]

    if value.upper() != value:
        candidates.append(value.upper())

    mold_name = None

    for candidate in candidates:
        if meta.has_field("ma_qr_khuon"):
            mold_name = frappe.db.get_value(
                MOLD_DOCTYPE,
                {"ma_qr_khuon": candidate},
                "name",
            )

        if not mold_name:
            mold_name = frappe.db.get_value(
                MOLD_DOCTYPE,
                {"ma_khuon": candidate},
                "name",
            )

        if not mold_name and frappe.db.exists(
            MOLD_DOCTYPE,
            candidate,
        ):
            mold_name = candidate

        if mold_name:
            break

    if not mold_name:
        frappe.throw(
            f"Không tìm thấy khuôn "
            f"<b>{frappe.utils.escape_html(value)}</b>."
        )

    return frappe.get_doc(MOLD_DOCTYPE, mold_name)


def get_location_document(scan_value):
    value = clean_scan_value(scan_value)

    if not value:
        frappe.throw("Chưa nhận được mã vị trí.")

    candidates = [value]

    if value.upper() != value:
        candidates.append(value.upper())

    location_name = None

    for candidate in candidates:
        location_name = frappe.db.get_value(
            LOCATION_DOCTYPE,
            {"ma_vi_tri": candidate},
            "name",
        )

        if not location_name and frappe.db.exists(
            LOCATION_DOCTYPE,
            candidate,
        ):
            location_name = candidate

        if location_name:
            break

    if not location_name:
        frappe.throw(
            f"Không tìm thấy vị trí "
            f"<b>{frappe.utils.escape_html(value)}</b>."
        )

    return frappe.get_doc(
        LOCATION_DOCTYPE,
        location_name,
    )


def validate_location_active(location_doc):
    meta = frappe.get_meta(LOCATION_DOCTYPE)

    if not meta.has_field("trang_thai"):
        return

    status = clean_scan_value(
        location_doc.get("trang_thai")
    )

    if status and status != "Hoạt động":
        frappe.throw(
            f"Vị trí <b>{location_doc.name}</b> "
            f"đang ở trạng thái <b>{status}</b>."
        )


def get_location_info(location_value):
    value = clean_scan_value(location_value)

    if not value:
        return {
            "name": "",
            "ma_vi_tri": "",
            "ma_kho": "",
            "ten_vi_tri": "",
        }

    try:
        location_doc = get_location_document(value)
    except Exception:
        return {
            "name": value,
            "ma_vi_tri": value,
            "ma_kho": "",
            "ten_vi_tri": "",
        }

    return {
        "name": location_doc.name,
        "ma_vi_tri": (
            location_doc.get("ma_vi_tri")
            or location_doc.name
        ),
        "ma_kho": location_doc.get("ma_kho") or "",
        "ten_vi_tri": (
            location_doc.get("ten_vi_tri") or ""
        ),
    }


def get_mold_at_location(location_name):
    return frappe.db.get_value(
        MOLD_DOCTYPE,
        {"vi_tri_khuon": location_name},
        ["name", "ma_khuon", "ten_khuon"],
        as_dict=True,
    )


@frappe.whitelist()
def get_mold_scan(ma_khuon_scan=None):
    """
    Bước 1:
    Quét mã khuôn và trả vị trí hiện tại từ Ho So Khuon.
    """
    mold_doc = get_mold_document(ma_khuon_scan)
    mold_doc.check_permission("read")

    current_location = get_location_info(
        mold_doc.get("vi_tri_khuon")
    )

    return {
        "name": mold_doc.name,
        "ma_khuon": (
            mold_doc.get("ma_khuon")
            or mold_doc.name
        ),
        "ten_khuon": mold_doc.get("ten_khuon") or "",
        "trang_thai": mold_doc.get("trang_thai") or "",
        "vi_tri_hien_tai": current_location,
    }


@frappe.whitelist()
def move_mold_location(
    ma_khuon_scan=None,
    vi_tri_moi=None,
):
    """
    Bước 2:
    Quét vị trí mới, cập nhật Ho So Khuon và tạo nhật ký.
    """
    mold_doc = get_mold_document(ma_khuon_scan)
    mold_doc.check_permission("write")

    new_location = get_location_document(vi_tri_moi)
    validate_location_active(new_location)

    old_location = clean_scan_value(
        mold_doc.get("vi_tri_khuon")
    )

    if old_location == new_location.name:
        frappe.throw(
            f"Khuôn <b>{mold_doc.ma_khuon or mold_doc.name}</b> "
            f"đã ở vị trí <b>{new_location.name}</b>."
        )

    occupied_mold = get_mold_at_location(
        new_location.name
    )

    if (
        occupied_mold
        and occupied_mold.get("name") != mold_doc.name
    ):
        occupied_code = (
            occupied_mold.get("ma_khuon")
            or occupied_mold.get("name")
        )

        frappe.throw(
            f"Vị trí <b>{new_location.name}</b> "
            f"đang chứa khuôn <b>{occupied_code}</b>."
        )

    mold_meta = frappe.get_meta(MOLD_DOCTYPE)

    mold_doc.vi_tri_khuon = new_location.name

    if mold_meta.has_field("ma_kho"):
        mold_doc.ma_kho = (
            new_location.get("ma_kho") or ""
        )

    if mold_meta.has_field("khu_vuc_vi_tri"):
        mold_doc.khu_vuc_vi_tri = (
            new_location.get("ten_vi_tri") or ""
        )

    mold_doc.save()

    old_location_link = (
        old_location
        if old_location
        and frappe.db.exists(
            LOCATION_DOCTYPE,
            old_location,
        )
        else None
    )

    frappe.get_doc({
        "doctype": LOCATION_LOG_DOCTYPE,
        "ma_khuon": mold_doc.name,
        "vi_tri_cu": old_location_link,
        "vi_tri_moi": new_location.name,
        "ma_kho": new_location.get("ma_kho") or "",
        "khu_vuc_vi_tri": (
            new_location.get("ten_vi_tri") or ""
        ),
        "thoi_gian_cap_nhat": now_datetime(),
        "nguoi_cap_nhat": frappe.session.user,
        "nguon_cap_nhat": "Quét mã",
    }).insert(ignore_permissions=True)

    return {
        "success": True,
        "ma_khuon": (
            mold_doc.get("ma_khuon")
            or mold_doc.name
        ),
        "ten_khuon": mold_doc.get("ten_khuon") or "",
        "vi_tri_cu": old_location or "Chưa có",
        "vi_tri_moi": (
            new_location.get("ma_vi_tri")
            or new_location.name
        ),
        "ma_kho": new_location.get("ma_kho") or "",
        "khu_vuc_vi_tri": (
            new_location.get("ten_vi_tri") or ""
        ),
    }