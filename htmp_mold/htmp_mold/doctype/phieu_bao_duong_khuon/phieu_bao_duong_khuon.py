import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import nowdate


DOCTYPE_PHIEU_BAO_DUONG = "Phieu Bao Duong Khuon"
DOCTYPE_HO_SO_KHUON = "Ho So Khuon"

TRANG_THAI_PHIEU_DANG_THUC_HIEN = "Đang thực hiện"
TRANG_THAI_PHIEU_HOAN_THANH = "Hoàn thành"
TRANG_THAI_PHIEU_HUY = "Hủy"

TRANG_THAI_KHUON_CHO_BAO_DUONG = "Chờ bảo dưỡng"
TRANG_THAI_KHUON_HOAT_DONG = "Hoạt động"

KET_QUA_DAT = "Đạt"
KET_QUA_THEO_DOI = "Theo dõi"

KET_QUA_HOP_LE = {
    KET_QUA_DAT,
    KET_QUA_THEO_DOI,
}


class PhieuBaoDuongKhuon(Document):
    def before_insert(self):
        """
        Gán thông tin mặc định khi tạo phiếu mới.
        """
        self.gan_thong_tin_draft_mac_dinh()

    def validate(self):
        """
        Chạy khi Save và Submit.

        - Kiểm tra mã khuôn.
        - Gán thông tin mặc định cho Draft.
        - Tính kết quả tổng.
        """
        self.kiem_tra_ma_khuon()
        self.gan_thong_tin_draft_mac_dinh()
        self.tinh_ket_qua_tong()

    def before_save(self):
        """
        Chạy ngay trước khi lưu Draft.

        Chặn một khuôn có nhiều phiếu bảo dưỡng
        Draft cùng lúc.
        """
        if self.docstatus != 0:
            return

        self.kiem_tra_phieu_bao_duong_dang_mo()

    def on_update(self):
        """
        Khi phiếu Draft được Save thành công,
        khuôn chuyển sang Chờ bảo dưỡng.
        """
        if self.docstatus != 0:
            return

        self.cap_nhat_trang_thai_khuon(
            TRANG_THAI_KHUON_CHO_BAO_DUONG
        )

    def before_submit(self):
        """
        Submit được hiểu là hoàn thành bảo dưỡng.

        Trước khi Submit:
        - Kiểm tra không có phiếu Draft khác.
        - Kiểm tra đầy đủ chi tiết bảo dưỡng.
        - Tính kết quả tổng.
        - Gán trạng thái và ngày hoàn thành.
        """
        self.kiem_tra_phieu_bao_duong_dang_mo()
        self.kiem_tra_truoc_khi_hoan_tat()
        self.tinh_ket_qua_tong()

        self.trang_thai = (
            TRANG_THAI_PHIEU_HOAN_THANH
        )

        if not self.ngay_hoan_thanh:
            self.ngay_hoan_thanh = nowdate()

        if not self.nguoi_thuc_hien:
            self.nguoi_thuc_hien = (
                frappe.session.user
            )

    def on_submit(self):
        """
        Sau khi hoàn thành bảo dưỡng:

        - Reset số shot hiện tại về 0.
        - Cập nhật ngày bảo dưỡng gần nhất.
        - Đưa khuôn về trạng thái Hoạt động.
        """
        ngay_hoan_thanh = (
            self.ngay_hoan_thanh
            or nowdate()
        )

        frappe.db.set_value(
            DOCTYPE_HO_SO_KHUON,
            self.ma_khuon,
            {
                "so_shot_hien_tai": 0,
                "ngay_bd_gan_nhat": ngay_hoan_thanh,
                "trang_thai": (
                    TRANG_THAI_KHUON_HOAT_DONG
                ),
            },
            update_modified=True,
        )

    def on_cancel(self):
        """
        Khi Cancel phiếu đã Submit:

        - Phiếu chuyển thành Hủy.
        - Khuôn trở lại Hoạt động.
        """
        self.db_set(
            "trang_thai",
            TRANG_THAI_PHIEU_HUY,
            update_modified=False,
        )

        self.trang_thai = TRANG_THAI_PHIEU_HUY

        self.cap_nhat_trang_thai_khuon(
            TRANG_THAI_KHUON_HOAT_DONG
        )

    def gan_thong_tin_draft_mac_dinh(self):
        """
        Đảm bảo phiếu Draft luôn có:

        - Trạng thái Đang thực hiện.
        - Người thực hiện.
        - Ngày bắt đầu.
        - Không có ngày hoàn thành.
        """
        if self.docstatus != 0:
            return

        self.trang_thai = (
            TRANG_THAI_PHIEU_DANG_THUC_HIEN
        )

        if not self.nguoi_thuc_hien:
            self.nguoi_thuc_hien = (
                frappe.session.user
            )

        if not self.ngay_bat_dau:
            self.ngay_bat_dau = nowdate()

        self.ngay_hoan_thanh = None

    def kiem_tra_ma_khuon(self):
        """
        Mã khuôn là bắt buộc và phải tồn tại
        trong Hồ Sơ Khuôn.
        """
        if not self.ma_khuon:
            frappe.throw(
                _("Vui lòng chọn Mã khuôn.")
            )

        if frappe.db.exists(
            DOCTYPE_HO_SO_KHUON,
            self.ma_khuon,
        ):
            return

        frappe.throw(
            _(
                "Không tìm thấy Hồ Sơ Khuôn {0}."
            ).format(
                frappe.bold(self.ma_khuon)
            )
        )

    def kiem_tra_phieu_bao_duong_dang_mo(self):
        """
        Mỗi khuôn chỉ được có một phiếu
        bảo dưỡng Draft tại một thời điểm.

        Loại trừ chính phiếu hiện tại để người dùng
        vẫn có thể sửa và Save lại phiếu đó.
        """
        if not self.ma_khuon:
            return

        filters = {
            "ma_khuon": self.ma_khuon,
            "docstatus": 0,
        }

        if self.name:
            filters["name"] = [
                "!=",
                self.name,
            ]

        phieu_dang_mo = frappe.get_all(
            DOCTYPE_PHIEU_BAO_DUONG,
            filters=filters,
            fields=["name"],
            order_by="creation asc",
            limit_page_length=1,
        )

        if not phieu_dang_mo:
            return

        ten_phieu = phieu_dang_mo[0].name

        frappe.throw(
            _(
                "Khuôn {0} đã có phiếu bảo dưỡng "
                "đang thực hiện: {1}."
            ).format(
                frappe.bold(self.ma_khuon),
                frappe.bold(ten_phieu),
            ),
            title=_("Trùng phiếu bảo dưỡng"),
        )

    def tinh_ket_qua_tong(self):
        """
        Quy tắc kết quả tổng:

        - Không có chi tiết: để trống.
        - Có dòng chưa chọn kết quả: để trống.
        - Có ít nhất một dòng Theo dõi: Theo dõi.
        - Tất cả các dòng đều Đạt: Đạt.
        """
        rows = (
            self.get("chi_tiet_bao_duong")
            or []
        )

        if not rows:
            self.ket_qua_tong = ""
            return

        ket_qua_cac_dong = [
            (row.ket_qua or "").strip()
            for row in rows
        ]

        if any(
            not ket_qua
            for ket_qua in ket_qua_cac_dong
        ):
            self.ket_qua_tong = ""
            return

        if KET_QUA_THEO_DOI in ket_qua_cac_dong:
            self.ket_qua_tong = KET_QUA_THEO_DOI
            return

        self.ket_qua_tong = KET_QUA_DAT

    def kiem_tra_truoc_khi_hoan_tat(self):
        """
        Kiểm tra toàn bộ dữ liệu trước khi Submit.
        """
        self.kiem_tra_ma_khuon()

        rows = (
            self.get("chi_tiet_bao_duong")
            or []
        )

        if not rows:
            frappe.throw(
                _(
                    "Phiếu chưa có chi tiết "
                    "bảo dưỡng."
                )
            )

        for row in rows:
            ket_qua = (
                row.ket_qua
                or ""
            ).strip()

            if not ket_qua:
                frappe.throw(
                    _(
                        "Dòng {0}: Chưa nhập "
                        "kết quả kiểm tra."
                    ).format(row.idx)
                )

            if ket_qua not in KET_QUA_HOP_LE:
                frappe.throw(
                    _(
                        "Dòng {0}: Kết quả {1} "
                        "không hợp lệ."
                    ).format(
                        row.idx,
                        frappe.bold(ket_qua),
                    )
                )

    def cap_nhat_trang_thai_khuon(
        self,
        trang_thai,
    ):
        """
        Helper cập nhật trạng thái Hồ Sơ Khuôn.
        """
        if not self.ma_khuon:
            return

        if not frappe.db.exists(
            DOCTYPE_HO_SO_KHUON,
            self.ma_khuon,
        ):
            return

        frappe.db.set_value(
            DOCTYPE_HO_SO_KHUON,
            self.ma_khuon,
            "trang_thai",
            trang_thai,
            update_modified=True,
        )