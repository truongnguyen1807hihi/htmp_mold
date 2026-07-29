import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import nowdate


DOCTYPE_HO_SO_KHUON = "Ho So Khuon"
DOCTYPE_YEU_CAU_SUA = "Yeu Cau Sua Khuon"
DOCTYPE_PHIEU_BAO_DUONG = "Phieu Bao Duong Khuon"

TRANG_THAI_DANG_SUA = "Đang sửa"
TRANG_THAI_HOAN_THANH = "Hoàn thành"
TRANG_THAI_HUY = "Hủy"

TRANG_THAI_KHUON_HOAT_DONG = "Hoạt động"
TRANG_THAI_KHUON_DANG_SUA = "Đang sửa"
TRANG_THAI_KHUON_CHO_BAO_DUONG = "Chờ bảo dưỡng"
TRANG_THAI_KHUON_HUY = "Hủy"

TRANG_THAI_HOP_LE = {
    TRANG_THAI_DANG_SUA,
    TRANG_THAI_HOAN_THANH,
    TRANG_THAI_HUY,
}


class YeuCauSuaKhuon(Document):
    def before_insert(self):
        """
        Phiếu mới luôn bắt đầu ở trạng thái Đang sửa.
        """
        self.trang_thai = TRANG_THAI_DANG_SUA
        self._gan_thong_tin_mac_dinh()

    def validate(self):
        """
        Chạy mỗi lần bấm Save.

        Trình tự:
        - Kiểm tra hồ sơ khuôn.
        - Không cho đổi mã khuôn sau lần lưu đầu.
        - Gán thông tin mặc định.
        - Kiểm tra trạng thái và luồng trạng thái.
        - Chỉ kiểm tra trùng khi trạng thái là Đang sửa.
        - Xử lý ngày hoàn thành theo trạng thái.
        """
        self._kiem_tra_ho_so_khuon()
        self._kiem_tra_khong_doi_ma_khuon()
        self._gan_thong_tin_mac_dinh()
        self._kiem_tra_trang_thai_hop_le()
        self._kiem_tra_chuyen_trang_thai()

        # Chỉ kiểm tra trùng/xung đột khi phiếu
        # đang thực sự ở trạng thái Đang sửa.
        if self.trang_thai == TRANG_THAI_DANG_SUA:
            self._kiem_tra_phieu_sua_dang_mo()
            self._kiem_tra_phieu_bao_duong_dang_mo()

        self._xu_ly_du_lieu_theo_trang_thai()

    def on_update(self):
        """
        Sau khi Save thành công,
        tính lại trạng thái Hồ Sơ Khuôn.
        """
        self._dong_bo_trang_thai_khuon()

    def before_submit(self):
        """
        Yêu cầu sửa khuôn sử dụng Save-only,
        không sử dụng Submit.
        """
        frappe.throw(
            _(
                "Yêu cầu sửa khuôn không sử dụng Submit. "
                "Hãy chọn trạng thái Hoàn thành hoặc Hủy "
                "rồi bấm Save."
            ),
            title=_("Không sử dụng Submit"),
        )

    def on_trash(self):
        """
        Chỉ cho xóa phiếu đang ở trạng thái Đang sửa.

        Phiếu Hoàn thành hoặc Hủy được giữ lại
        làm lịch sử sửa chữa.
        """
        if self.trang_thai != TRANG_THAI_DANG_SUA:
            frappe.throw(
                _(
                    "Chỉ được xóa yêu cầu đang ở "
                    "trạng thái Đang sửa."
                )
            )

        # Phiếu vẫn còn trong database tại thời điểm
        # on_trash chạy nên phải bỏ qua chính nó.
        self._dong_bo_trang_thai_khuon(
            bo_qua_phieu_hien_tai=True
        )

    def _gan_thong_tin_mac_dinh(self):
        """
        Gán ngày ghi nhận và người ghi nhận.
        """
        if not self.ngay_ghi_nhan:
            self.ngay_ghi_nhan = nowdate()

        if not self.nguoi_ghi_nhan:
            self.nguoi_ghi_nhan = (
                self._lay_nhan_vien_hien_tai()
            )

        if not self.nguoi_ghi_nhan:
            frappe.throw(
                _(
                    "Tài khoản hiện tại chưa được liên kết "
                    "với Nhân viên đang hoạt động."
                )
            )

    def _kiem_tra_ho_so_khuon(self):
        """
        Kiểm tra mã khuôn:
        - Bắt buộc chọn.
        - Phải tồn tại.
        - Không được ở trạng thái Hủy.
        """
        if not self.ma_khuon:
            frappe.throw(
                _("Vui lòng chọn Mã khuôn.")
            )

        khuon = frappe.db.get_value(
            DOCTYPE_HO_SO_KHUON,
            self.ma_khuon,
            [
                "name",
                "trang_thai",
            ],
            as_dict=True,
        )

        if not khuon:
            frappe.throw(
                _(
                    "Không tìm thấy Hồ Sơ Khuôn {0}."
                ).format(
                    frappe.bold(self.ma_khuon)
                )
            )

        if khuon.trang_thai == TRANG_THAI_KHUON_HUY:
            frappe.throw(
                _(
                    "Khuôn {0} đang ở trạng thái Hủy, "
                    "không thể thực hiện sửa chữa."
                ).format(
                    frappe.bold(self.ma_khuon)
                )
            )

    def _kiem_tra_khong_doi_ma_khuon(self):
        """
        Không cho đổi mã khuôn sau khi phiếu
        đã được Save lần đầu.
        """
        old_doc = self.get_doc_before_save()

        if not old_doc:
            return

        old_ma_khuon = old_doc.ma_khuon

        if not old_ma_khuon:
            return

        if old_ma_khuon == self.ma_khuon:
            return

        frappe.throw(
            _(
                "Không được thay đổi Mã khuôn sau khi "
                "yêu cầu sửa đã được lưu. "
                "Hãy xóa phiếu đang sửa và tạo phiếu mới."
            )
        )

    def _kiem_tra_trang_thai_hop_le(self):
        """
        Chỉ chấp nhận ba trạng thái nghiệp vụ.
        """
        if self.trang_thai in TRANG_THAI_HOP_LE:
            return

        frappe.throw(
            _(
                "Trạng thái {0} không hợp lệ."
            ).format(
                frappe.bold(
                    self.trang_thai or "Trống"
                )
            )
        )

    def _kiem_tra_chuyen_trang_thai(self):
        """
        Luồng trạng thái:

        Đang sửa -> Hoàn thành
        Đang sửa -> Hủy

        Hoàn thành và Hủy là trạng thái cuối,
        không được chuyển ngược hoặc đổi qua lại.
        """
        old_doc = self.get_doc_before_save()

        if not old_doc:
            return

        old_status = (
            old_doc.trang_thai
            or TRANG_THAI_DANG_SUA
        )

        new_status = self.trang_thai

        if old_status == new_status:
            return

        if old_status == TRANG_THAI_DANG_SUA:
            if new_status in {
                TRANG_THAI_HOAN_THANH,
                TRANG_THAI_HUY,
            }:
                return

        frappe.throw(
            _(
                "Không được chuyển trạng thái từ {0} "
                "sang {1}."
            ).format(
                frappe.bold(old_status),
                frappe.bold(new_status),
            ),
            title=_("Chuyển trạng thái không hợp lệ"),
        )

    def _xu_ly_du_lieu_theo_trang_thai(self):
        """
        Chuẩn hóa dữ liệu theo trạng thái.

        Đang sửa:
        - Xóa ngày hoàn thành.

        Hoàn thành:
        - Bắt buộc có phương án sửa.
        - Tự ghi ngày hoàn thành.

        Hủy:
        - Không ghi ngày hoàn thành.
        """
        if self.trang_thai == TRANG_THAI_DANG_SUA:
            self.ngay_hoan_thanh = None
            return

        if self.trang_thai == TRANG_THAI_HOAN_THANH:
            phuong_an_sua = str(
                self.phuong_an_sua or ""
            ).strip()

            if not phuong_an_sua:
                frappe.throw(
                    _(
                        "Vui lòng nhập Phương án sửa "
                        "trước khi hoàn thành."
                    )
                )

            if not self.ngay_hoan_thanh:
                self.ngay_hoan_thanh = nowdate()

            return

        if self.trang_thai == TRANG_THAI_HUY:
            self.ngay_hoan_thanh = None

    def _kiem_tra_phieu_sua_dang_mo(self):
        """
        Mỗi khuôn chỉ được có một yêu cầu
        ở trạng thái Đang sửa.

        Hàm này không chạy khi phiếu hiện tại
        chuyển sang Hoàn thành hoặc Hủy.
        """
        phieu_dang_mo = (
            self._tim_phieu_sua_khac_dang_mo()
        )

        if not phieu_dang_mo:
            return

        frappe.throw(
            _(
                "Khuôn {0} đã có yêu cầu sửa "
                "đang thực hiện: {1}."
            ).format(
                frappe.bold(self.ma_khuon),
                frappe.bold(phieu_dang_mo),
            ),
            title=_("Trùng yêu cầu sửa"),
        )

    def _kiem_tra_phieu_bao_duong_dang_mo(self):
        """
        Không cho bắt đầu sửa nếu khuôn đang có
        phiếu bảo dưỡng Draft.
        """
        phieu_bao_duong = (
            self._tim_phieu_bao_duong_dang_mo()
        )

        if not phieu_bao_duong:
            return

        frappe.throw(
            _(
                "Khuôn {0} đang có phiếu bảo dưỡng "
                "đang thực hiện: {1}. "
                "Không thể đồng thời sửa chữa."
            ).format(
                frappe.bold(self.ma_khuon),
                frappe.bold(phieu_bao_duong),
            ),
            title=_("Khuôn đang bảo dưỡng"),
        )

    def _tim_phieu_sua_khac_dang_mo(self):
        """
        Tìm một yêu cầu sửa khác đang mở
        của cùng khuôn.

        Loại trừ chính phiếu hiện tại.
        """
        if not self.ma_khuon:
            return None

        filters = {
            "ma_khuon": self.ma_khuon,
            "trang_thai": TRANG_THAI_DANG_SUA,
            "docstatus": 0,
        }

        if self.name:
            filters["name"] = [
                "!=",
                self.name,
            ]

        return frappe.db.get_value(
            DOCTYPE_YEU_CAU_SUA,
            filters,
            "name",
        )

    def _tim_phieu_bao_duong_dang_mo(self):
        """
        Tìm phiếu bảo dưỡng Draft của khuôn.

        docstatus = 0 là điều kiện chính xác định
        một phiếu bảo dưỡng đang mở.
        """
        if not self.ma_khuon:
            return None

        return frappe.db.get_value(
            DOCTYPE_PHIEU_BAO_DUONG,
            {
                "ma_khuon": self.ma_khuon,
                "docstatus": 0,
            },
            "name",
        )

    def _dong_bo_trang_thai_khuon(
        self,
        bo_qua_phieu_hien_tai=False,
    ):
        """
        Tính lại trạng thái Hồ Sơ Khuôn.

        Thứ tự ưu tiên:
        1. Còn yêu cầu sửa đang mở -> Đang sửa.
        2. Còn bảo dưỡng đang mở -> Chờ bảo dưỡng.
        3. Không còn nghiệp vụ mở -> Hoạt động.
        """
        if not self.ma_khuon:
            return

        trang_thai_khuon = frappe.db.get_value(
            DOCTYPE_HO_SO_KHUON,
            self.ma_khuon,
            "trang_thai",
        )

        if not trang_thai_khuon:
            return

        # Không tự ghi đè khuôn đã bị Hủy.
        if trang_thai_khuon == TRANG_THAI_KHUON_HUY:
            return

        # Phiếu hiện tại vừa được Save ở trạng thái
        # Đang sửa nên ưu tiên trạng thái Đang sửa.
        if (
            self.trang_thai == TRANG_THAI_DANG_SUA
            and not bo_qua_phieu_hien_tai
        ):
            self._cap_nhat_trang_thai_khuon(
                TRANG_THAI_KHUON_DANG_SUA
            )
            return

        phieu_sua_khac = (
            self._tim_phieu_sua_khac_dang_mo()
        )

        if phieu_sua_khac:
            self._cap_nhat_trang_thai_khuon(
                TRANG_THAI_KHUON_DANG_SUA
            )
            return

        phieu_bao_duong = (
            self._tim_phieu_bao_duong_dang_mo()
        )

        if phieu_bao_duong:
            self._cap_nhat_trang_thai_khuon(
                TRANG_THAI_KHUON_CHO_BAO_DUONG
            )
            return

        self._cap_nhat_trang_thai_khuon(
            TRANG_THAI_KHUON_HOAT_DONG
        )

    def _cap_nhat_trang_thai_khuon(
        self,
        trang_thai,
    ):
        """
        Cập nhật trạng thái Hồ Sơ Khuôn.
        """
        if not self.ma_khuon:
            return

        frappe.db.set_value(
            DOCTYPE_HO_SO_KHUON,
            self.ma_khuon,
            "trang_thai",
            trang_thai,
            update_modified=True,
        )

    def _lay_nhan_vien_hien_tai(self):
        """
        Lấy Employee đang hoạt động được liên kết
        với tài khoản đăng nhập.
        """
        return frappe.db.get_value(
            "Employee",
            {
                "user_id": frappe.session.user,
                "status": "Active",
            },
            "name",
        )