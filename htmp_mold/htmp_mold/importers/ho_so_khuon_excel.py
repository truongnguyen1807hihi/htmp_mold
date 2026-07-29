from __future__ import annotations
from collections import Counter
from datetime import date, datetime
from pathlib import Path
from typing import Any, Iterable
import frappe
from openpyxl import load_workbook
from openpyxl.utils.datetime import from_excel


DOCTYPE = "Ho So Khuon"
MASTER_SHEET = "Bảo dưỡng"
TECHNICAL_SHEET = "Kỹ thuật"

STAGE_KHUON_MOI = "Khuôn mới"
STAGE_KHUON_MP = "Khuôn MP"
STAGE_CHUA_XAC_DINH = "Chưa xác định"

STATUS_HOAT_DONG = "Hoạt động"
STATUS_DANG_SUA = "Đang sửa"
STATUS_HUY = "Hủy"

# Bản ghi test đã được nhận diện trong workbook hiện tại.
DEFAULT_SKIP_CODES = {"K_ERPTEST-1"}

CLASSIFICATION_MAP = {
    "0 - Khuôn đang phát triển": STAGE_KHUON_MOI,
    "1 - Khuôn đã phát triển": STAGE_KHUON_MP,
}

SOURCE_STATUS_MAP = {
    "Sử dụng": STATUS_HOAT_DONG,
    "Không sử dụng": STATUS_HUY,
}

# Mapping trực tiếp từ sheet Bảo dưỡng sang Ho So Khuon.
MASTER_FIELD_MAP = {
    "Mã HI": "ma_hi",
    "Tên khuôn": "ten_khuon",
    "Loại khuôn": "loai_khuon",
    "Số shot bảo hành khuôn": "shot_bao_hanh",
    "Số cavity (lòng khuôn) (PCS)": "tong_so_cavity",
    "Die no": "die_no",
    "Loại gate (cổng)": "loai_gate",
    "Số cổng hot/runner": "so_cong_hot_runner",
    "SL ốc nước/kích thước ốc nước (Pcs)": "oc_nuoc",
    "Số cổng van dầu": "van_dau",
    "Trọng lượng khuôn (Kg)": "trong_luong",
    "Đường kính bạc phun": "duong_kinh_bac_phun",
    "Đường kính vòng định vị (mm)": "vong_dinh_vi",
    "Kích thước khuôn (RxCxD)": "kich_thuoc_khuon",
    "Ngày sản xuất cuối cùng": "ngay_san_xuat_cuoi",
    "Vị trí HSK": "vi_tri_hsk",
    "Ngày nhận khuôn": "ngay_nhan",
    "Số shot bảo trì": "chu_ky_bao_duong_shot",
    "TG bảo trì tối đa": "chu_ky_bao_duong_ngay",
    "Loại bề mặt": "loai_be_mat",
    "Số bộ insert": "insert_sets",
    "Số lượng chốt date": "chot_date",
    "Số lượng slider": "slider",
    "Nhiệt độ khuôn": "nhiet_do_khuon",
    "Tình trạng khuôn": "tinh_trang_khuon",
    "Số lượng lifter (đẩy xiên)": "lifter",
    "Tổng số shot": "tong_so_shot",
    "Ngày bảo dưỡng gần nhất": "ngay_bd_gan_nhat",
    "Số shot bảo dưỡng gần nhất": "so_shot_bd_gan_nhat",
    "Số shot sau bảo dưỡng": "so_shot_hien_tai",
    "Màu nhựa": "mau_nhua",
    "Ghi chú": "ghi_chu_chung",
}

# Mapping trực tiếp từ sheet Kỹ thuật sang Ho So Khuon.
TECHNICAL_FIELD_MAP = {
    "SL kìm cắt gate tự động": "sl_kim_cat_gate_tu_dong",
    "SL timer": "sl_timer",
    "Loại timer": "loai_timer",
    "Nhiệt độ sấy (*C)": "nhiet_do_say",
    "Thời gian timer (s)": "thoi_gian_timer",
    "Ngày bắt đầu làm khuôn": "ngay_bat_dau_lam_khuon",
    "Ngày bảo hành gần nhất": "ngay_bao_hanh_gan_nhat",
    "Sấy nhựa": "say_nhua",
    "Chiều dài đẩy thoát SP (mm)": "chieu_dai_day_thoat_sp",
    "Áp lực phun lớn nhất": "ap_luc_phun_lon_nhat",
    "Áp lực nén lớn nhất (MPA)": "ap_luc_nen_lon_nhat",
    "Loại máy ổn định nhiệt": "loai_may_on_dinh_nhiet",
    "Thời gian sấy tối thiểu (Giờ)": "thoi_gian_say_toi_thieu",
    "Loại máy sấy": "loai_may_say",
    "SL máy bơm chiller": "sl_may_bom_chiller",
    "SL máy bơm nước nóng": "sl_may_bom_nuoc_nong",
    "SL máy bơm dầu": "sl_may_bom_dau",
}

INT_FIELDS = {
    "shot_bao_hanh",
    "tong_so_cavity",
    "so_cong_hot_runner",
    "chu_ky_bao_duong_shot",
    "chu_ky_bao_duong_ngay",
    "insert_sets",
    "chot_date",
    "slider",
    "lifter",
    "tong_so_shot",
    "so_shot_bd_gan_nhat",
    "so_shot_hien_tai",
    "sl_kim_cat_gate_tu_dong",
    "sl_timer",
    "sl_may_bom_chiller",
    "sl_may_bom_nuoc_nong",
    "sl_may_bom_dau",
}

FLOAT_FIELDS = {
    "trong_luong",
    "vong_dinh_vi",
    "nhiet_do_say",
    "thoi_gian_timer",
    "chieu_dai_day_thoat_sp",
    "ap_luc_phun_lon_nhat",
    "ap_luc_nen_lon_nhat",
    "thoi_gian_say_toi_thieu",
}

DATE_FIELDS = {
    "ngay_san_xuat_cuoi",
    "ngay_nhan",
    "ngay_bd_gan_nhat",
    "ngay_bat_dau_lam_khuon",
    "ngay_bao_hanh_gan_nhat",
}

# Data fields cần giữ dạng text, kể cả khi Excel đang lưu số 0.
TEXT_FIELDS = {
    "ma_hi",
    "ten_khuon",
    "loai_khuon",
    "die_no",
    "loai_gate",
    "oc_nuoc",
    "van_dau",
    "duong_kinh_bac_phun",
    "kich_thuoc_khuon",
    "vi_tri_hsk",
    "loai_be_mat",
    "nhiet_do_khuon",
    "tinh_trang_khuon",
    "mau_nhua",
    "ghi_chu_chung",
    "loai_timer",
    "say_nhua",
    "loai_may_on_dinh_nhiet",
    "loai_may_say",
}


class ImportValidationError(Exception):
    pass


def clean_text(value: Any) -> str:
    if value is None:
        return ""
    return " ".join(str(value).strip().split())


def normalize_mold_code(value: Any) -> str:
    return clean_text(value).upper()


def is_blank(value: Any) -> bool:
    return value is None or (isinstance(value, str) and not value.strip())


def to_int(value: Any) -> int | None:
    if is_blank(value):
        return None
    try:
        return int(float(value))
    except (TypeError, ValueError):
        raise ImportValidationError(f"Không chuyển được sang Int: {value!r}")


def to_float(value: Any) -> float | None:
    if is_blank(value):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        raise ImportValidationError(f"Không chuyển được sang Float: {value!r}")


def to_text(value: Any) -> str | None:
    if is_blank(value):
        return None

    if isinstance(value, float) and value.is_integer():
        return str(int(value))

    return clean_text(value)


def to_date(value: Any, workbook_epoch: Any) -> date | None:
    if is_blank(value):
        return None

    if isinstance(value, datetime):
        return value.date()

    if isinstance(value, date):
        return value

    if isinstance(value, (int, float)):
        converted = from_excel(value, epoch=workbook_epoch)
        return converted.date() if isinstance(converted, datetime) else converted

    text = clean_text(value)
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y"):
        try:
            return datetime.strptime(text, fmt).date()
        except ValueError:
            pass

    raise ImportValidationError(f"Không chuyển được sang Date: {value!r}")


def convert_field_value(fieldname: str, value: Any, workbook_epoch: Any) -> Any:
    if fieldname in INT_FIELDS:
        return to_int(value)
    if fieldname in FLOAT_FIELDS:
        return to_float(value)
    if fieldname in DATE_FIELDS:
        return to_date(value, workbook_epoch)
    if fieldname in TEXT_FIELDS:
        return to_text(value)
    return value


def get_sheet_rows(worksheet: Any) -> Iterable[tuple[int, dict[str, Any]]]:
    header_values = next(
        worksheet.iter_rows(min_row=1, max_row=1, values_only=True)
    )
    headers = [clean_text(value) for value in header_values]

    if len(headers) != len(set(headers)):
        duplicates = [
            header
            for header, count in Counter(headers).items()
            if header and count > 1
        ]
        raise ImportValidationError(
            f"Sheet {worksheet.title} có cột trùng: {duplicates}"
        )

    for row_number, values in enumerate(
        worksheet.iter_rows(min_row=2, values_only=True),
        start=2,
    ):
        if all(is_blank(value) for value in values):
            continue
        yield row_number, dict(zip(headers, values))


def require_headers(
    worksheet: Any,
    required_headers: set[str],
) -> None:
    header_values = next(
        worksheet.iter_rows(min_row=1, max_row=1, values_only=True)
    )
    available = {clean_text(value) for value in header_values}
    missing = sorted(required_headers - available)

    if missing:
        raise ImportValidationError(
            f"Sheet {worksheet.title} thiếu cột: {missing}"
        )


def resolve_stage(raw_classification: Any) -> str:
    source = clean_text(raw_classification)

    if source in CLASSIFICATION_MAP:
        return CLASSIFICATION_MAP[source]

    # "2 - Khuôn đang sửa" không phải lifecycle stage.
    # Nếu chưa có hồ sơ cũ để xác định giai đoạn trước đó thì để Chưa xác định.
    if source == "2 - Khuôn đang sửa":
        return STAGE_CHUA_XAC_DINH

    raise ImportValidationError(
        f"Phân loại HSK không hợp lệ: {source or '(rỗng)'}"
    )


def resolve_operating_status(
    raw_status: Any,
    raw_classification: Any,
) -> str:
    source_status = clean_text(raw_status)
    source_classification = clean_text(raw_classification)

    # Không sử dụng luôn ưu tiên là Hủy.
    if source_status == "Không sử dụng":
        return STATUS_HUY

    if source_status != "Sử dụng":
        raise ImportValidationError(
            f"Trạng thái nguồn không hợp lệ: {source_status or '(rỗng)'}"
        )

    if source_classification == "2 - Khuôn đang sửa":
        return STATUS_DANG_SUA

    return STATUS_HOAT_DONG


def build_direct_values(
    row: dict[str, Any],
    mapping: dict[str, str],
    workbook_epoch: Any,
) -> dict[str, Any]:
    result: dict[str, Any] = {}

    for excel_header, fieldname in mapping.items():
        result[fieldname] = convert_field_value(
            fieldname,
            row.get(excel_header),
            workbook_epoch,
        )

    return result


def validate_doctype_fields() -> list[str]:
    meta = frappe.get_meta(DOCTYPE)
    expected_fields = {
        "ma_khuon",
        "stage",
        "trang_thai",
        "phan_loai_hsk",
        "trang_thai_nguon",
        *MASTER_FIELD_MAP.values(),
        *TECHNICAL_FIELD_MAP.values(),
    }
    return sorted(
        fieldname
        for fieldname in expected_fields
        if not meta.has_field(fieldname)
    )


def load_source(file_path: str) -> tuple[Any, list[tuple[int, dict]], dict[str, tuple[int, dict]]]:
    source_path = Path(file_path).expanduser().resolve()

    if not source_path.exists():
        raise ImportValidationError(f"Không tìm thấy file: {source_path}")

    workbook = load_workbook(
        filename=str(source_path),
        read_only=True,
        data_only=True,
    )

    missing_sheets = [
        name
        for name in (MASTER_SHEET, TECHNICAL_SHEET)
        if name not in workbook.sheetnames
    ]
    if missing_sheets:
        raise ImportValidationError(f"Thiếu sheet: {missing_sheets}")

    master_ws = workbook[MASTER_SHEET]
    technical_ws = workbook[TECHNICAL_SHEET]

    require_headers(
        master_ws,
        {
            "Mã khuôn",
            "Phân loại HSK",
            "Trạng thái",
            *MASTER_FIELD_MAP.keys(),
        },
    )
    require_headers(
        technical_ws,
        {"Mã khuôn", *TECHNICAL_FIELD_MAP.keys()},
    )

    master_rows = list(get_sheet_rows(master_ws))
    technical_rows: dict[str, tuple[int, dict]] = {}
    duplicate_technical_codes: list[str] = []

    for row_number, row in get_sheet_rows(technical_ws):
        code = normalize_mold_code(row.get("Mã khuôn"))
        if not code:
            continue
        if code in technical_rows:
            duplicate_technical_codes.append(code)
            continue
        technical_rows[code] = (row_number, row)

    if duplicate_technical_codes:
        raise ImportValidationError(
            "Sheet Kỹ thuật có mã khuôn trùng: "
            + ", ".join(sorted(set(duplicate_technical_codes))[:20])
        )

    return workbook, master_rows, technical_rows


def preview_import(
    file_path: str,
    limit: int = 0,
    skip_codes: list[str] | None = None,
) -> dict[str, Any]:
    """Đọc và kiểm tra file, không ghi DB."""
    missing_fields = validate_doctype_fields()
    if missing_fields:
        raise ImportValidationError(
            f"Ho So Khuon thiếu field: {missing_fields}"
        )

    workbook, master_rows, technical_rows = load_source(file_path)
    skip_set = {
        normalize_mold_code(code)
        for code in (skip_codes or DEFAULT_SKIP_CODES)
    }

    seen_master: set[str] = set()
    duplicate_master: list[str] = []
    errors: list[dict[str, Any]] = []
    samples: list[dict[str, Any]] = []
    stage_counter: Counter[str] = Counter()
    status_counter: Counter[str] = Counter()
    missing_technical: list[str] = []
    skipped: list[str] = []
    valid_count = 0

    rows_to_check = master_rows[:limit] if limit else master_rows

    for row_number, master_row in rows_to_check:
        code = normalize_mold_code(master_row.get("Mã khuôn"))

        if not code:
            errors.append({
                "sheet": MASTER_SHEET,
                "row": row_number,
                "error": "Thiếu Mã khuôn",
            })
            continue

        if code in seen_master:
            duplicate_master.append(code)
            continue
        seen_master.add(code)

        if code in skip_set:
            skipped.append(code)
            continue

        technical_item = technical_rows.get(code)
        technical_row = technical_item[1] if technical_item else {}
        if not technical_item:
            missing_technical.append(code)

        try:
            values = build_direct_values(
                master_row,
                MASTER_FIELD_MAP,
                workbook.epoch,
            )
            values.update(
                build_direct_values(
                    technical_row,
                    TECHNICAL_FIELD_MAP,
                    workbook.epoch,
                )
            )

            raw_classification = clean_text(
                master_row.get("Phân loại HSK")
            )
            raw_status = clean_text(master_row.get("Trạng thái"))

            values.update({
                "ma_khuon": code,
                "phan_loai_hsk": raw_classification,
                "stage": resolve_stage(raw_classification),
                "trang_thai_nguon": raw_status,
                "trang_thai": resolve_operating_status(
                    raw_status,
                    raw_classification,
                ),
            })

            stage_counter[values["stage"]] += 1
            status_counter[values["trang_thai"]] += 1
            valid_count += 1

            if len(samples) < 10:
                samples.append({
                    "master_row": row_number,
                    "technical_row": technical_item[0]
                    if technical_item
                    else None,
                    "ma_khuon": code,
                    "stage": values["stage"],
                    "trang_thai": values["trang_thai"],
                    "ten_khuon": values.get("ten_khuon"),
                })

        except Exception as exc:
            errors.append({
                "sheet": MASTER_SHEET,
                "row": row_number,
                "ma_khuon": code,
                "error": str(exc),
            })

    extra_technical = sorted(set(technical_rows) - seen_master)

    return {
        "file": str(Path(file_path).expanduser().resolve()),
        "checked_rows": len(rows_to_check),
        "valid_rows": valid_count,
        "skipped_rows": len(skipped),
        "skipped_codes": skipped[:20],
        "duplicate_master_codes": sorted(set(duplicate_master))[:20],
        "missing_technical_count": len(missing_technical),
        "missing_technical_codes": missing_technical[:20],
        "extra_technical_count": len(extra_technical),
        "extra_technical_codes": extra_technical[:20],
        "stage_counts": dict(stage_counter),
        "status_counts": dict(status_counter),
        "error_count": len(errors),
        "errors": errors[:50],
        "samples": samples,
        "note": (
            "File hiện tại không có cột Khách hàng; importer không chạm "
            "khach_hang/khach_hang_nguon. Vị trí HSK chỉ map vào vi_tri_hsk, "
            "không tự tạo Link vi_tri_khuon."
        ),
    }


def import_parent_molds(
    file_path: str,
    limit: int = 0,
    dry_run: int = 1,
    update_existing: int = 1,
    commit_every: int = 100,
    skip_codes: list[str] | None = None,
) -> dict[str, Any]:
    """Import hai sheet master + kỹ thuật vào Ho So Khuon.

    Chính sách update:
    - Field có dữ liệu từ Excel sẽ cập nhật.
    - Field rỗng trong Excel không xóa dữ liệu đang có.
    - stage/trang_thai và hai field nguồn luôn cập nhật vì file là nguồn chính.
    - Khuôn đã là MP không bị hạ về Khuôn mới; dòng đó được báo conflict.
    """
    dry_run = bool(int(dry_run))
    update_existing = bool(int(update_existing))
    limit = int(limit or 0)
    commit_every = max(int(commit_every or 100), 1)

    preview = preview_import(
        file_path=file_path,
        limit=limit,
        skip_codes=skip_codes,
    )
    if dry_run or preview["error_count"]:
        preview["dry_run"] = True
        return preview

    workbook, master_rows, technical_rows = load_source(file_path)
    skip_set = {
        normalize_mold_code(code)
        for code in (skip_codes or DEFAULT_SKIP_CODES)
    }
    rows_to_import = master_rows[:limit] if limit else master_rows

    result: dict[str, Any] = {
        "created": 0,
        "updated": 0,
        "skipped": 0,
        "conflicts": 0,
        "failed": 0,
        "errors": [],
    }

    for index, (row_number, master_row) in enumerate(rows_to_import, start=1):
        code = normalize_mold_code(master_row.get("Mã khuôn"))
        if not code or code in skip_set:
            result["skipped"] += 1
            continue

        technical_item = technical_rows.get(code)
        technical_row = technical_item[1] if technical_item else {}

        try:
            values = build_direct_values(
                master_row,
                MASTER_FIELD_MAP,
                workbook.epoch,
            )
            values.update(
                build_direct_values(
                    technical_row,
                    TECHNICAL_FIELD_MAP,
                    workbook.epoch,
                )
            )

            raw_classification = clean_text(
                master_row.get("Phân loại HSK")
            )
            raw_status = clean_text(master_row.get("Trạng thái"))
            proposed_stage = resolve_stage(raw_classification)

            values.update({
                "ma_khuon": code,
                "phan_loai_hsk": raw_classification,
                "stage": proposed_stage,
                "trang_thai_nguon": raw_status,
                "trang_thai": resolve_operating_status(
                    raw_status,
                    raw_classification,
                ),
            })

            existing_name = frappe.db.get_value(
                DOCTYPE,
                {"ma_khuon": code},
                "name",
            )

            if existing_name:
                if not update_existing:
                    result["skipped"] += 1
                    continue

                doc = frappe.get_doc(DOCTYPE, existing_name)
                old_stage = clean_text(doc.stage)

                if (
                    old_stage == STAGE_KHUON_MP
                    and proposed_stage == STAGE_KHUON_MOI
                ):
                    result["conflicts"] += 1
                    result["errors"].append({
                        "row": row_number,
                        "ma_khuon": code,
                        "error": (
                            "DB đang là Khuôn MP nhưng Excel đề xuất Khuôn mới; "
                            "không tự chuyển ngược."
                        ),
                    })
                    continue

                for fieldname, value in values.items():
                    # Không xóa dữ liệu đã được bổ sung thủ công bằng ô Excel rỗng.
                    if value is not None or fieldname in {
                        "stage",
                        "trang_thai",
                        "phan_loai_hsk",
                        "trang_thai_nguon",
                    }:
                        doc.set(fieldname, value)

                doc.save(ignore_permissions=True)
                result["updated"] += 1

            else:
                doc = frappe.new_doc(DOCTYPE)
                for fieldname, value in values.items():
                    doc.set(fieldname, value)
                doc.insert(ignore_permissions=True)
                result["created"] += 1

            if index % commit_every == 0:
                frappe.db.commit()

        except Exception as exc:
            result["failed"] += 1
            result["errors"].append({
                "row": row_number,
                "ma_khuon": code,
                "error": str(exc),
            })
            frappe.log_error(
                frappe.get_traceback(),
                f"Import Ho So Khuon - dòng {row_number} - {code}",
            )

    frappe.db.commit()
    result["dry_run"] = False
    result["total_processed"] = sum(
        result[key]
        for key in (
            "created",
            "updated",
            "skipped",
            "conflicts",
            "failed",
        )
    )
    return result