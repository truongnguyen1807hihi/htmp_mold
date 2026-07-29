frappe.query_reports["Khuon Dang Sua"] = {
  filters: [
    {
      fieldname: "ma_khuon",
      label: __("Mã khuôn"),
      fieldtype: "Link",
      options: "Ho So Khuon",
    },
    {
      fieldname: "stage",
      label: __("Giai đoạn"),
      fieldtype: "Select",
      options: [
        "",
        "Khuôn MP",
        "Khuôn mới",
      ],
      default: "Khuôn MP",
    },
    {
      fieldname: "loai_loi",
      label: __("Loại lỗi"),
      fieldtype: "Link",
      options: "Danh Muc Loi Khuon",
    },
    {
      fieldname: "kha_nang_tiep_tuc_san_xuat",
      label: __("Khả năng chạy"),
      fieldtype: "Select",
      options: [
        "",
        "Có thể chạy",
        "Không thể chạy",
      ],
    },
    {
      fieldname: "nguoi_ghi_nhan",
      label: __("Người ghi nhận"),
      fieldtype: "Link",
      options: "Employee",
    },
    {
      fieldname: "vi_tri_khuon",
      label: __("Vị trí khuôn"),
      fieldtype: "Data",
    },
  ],

  onload(report) {
    report.page.add_inner_button(
      __("Tạo yêu cầu sửa"),
      () => {
        const maKhuon =
          report.get_filter_value("ma_khuon");

        frappe.route_options = maKhuon
          ? { ma_khuon: maKhuon }
          : {};

        frappe.new_doc("Yeu Cau Sua Khuon");
      }
    );

    report.page.add_inner_button(
      __("Mở hồ sơ khuôn"),
      () => {
        const maKhuon =
          report.get_filter_value("ma_khuon");

        if (!maKhuon) {
          frappe.msgprint({
            title: __("Chưa chọn khuôn"),
            message: __(
              "Chọn Mã khuôn trong bộ lọc trước."
            ),
            indicator: "orange",
          });

          return;
        }

        frappe.set_route(
          "Form",
          "Ho So Khuon",
          maKhuon
        );
      }
    );
  },

  formatter(
    value,
    row,
    column,
    data,
    defaultFormatter
  ) {
    value = defaultFormatter(
      value,
      row,
      column,
      data
    );

    if (!data) {
      return value;
    }

    if (
      column.fieldname ===
      "kha_nang_tiep_tuc_san_xuat"
    ) {
      const classification =
        data.kha_nang_tiep_tuc_san_xuat || "";

      if (classification === "Có thể chạy") {
        return `
          <span class="indicator-pill orange">
            ${__("Có thể chạy")}
          </span>
        `;
      }

      if (classification === "Không thể chạy") {
        return `
          <span class="indicator-pill red">
            ${__("Không thể chạy")}
          </span>
        `;
      }

      return `
        <span class="indicator-pill gray">
          ${__("Chưa phân loại")}
        </span>
      `;
    }

    if (
      column.fieldname === "so_ngay_dang_sua"
    ) {
      const days = Number(
        data.so_ngay_dang_sua || 0
      );

      let color = "var(--green-600)";

      if (days >= 7) {
        color = "var(--red-600)";
      } else if (days >= 3) {
        color = "var(--orange-600)";
      }

      return `
        <strong style="color: ${color};">
          ${value}
        </strong>
      `;
    }

    if (column.fieldname === "trang_thai") {
      return `
        <span class="indicator-pill red">
          ${frappe.utils.escape_html(
            data.trang_thai || "Đang sửa"
          )}
        </span>
      `;
    }

    if (
      column.fieldname === "vi_tri_khuon" &&
      !data.vi_tri_khuon
    ) {
      return `
        <span class="indicator-pill gray">
          ${__("Chưa có vị trí")}
        </span>
      `;
    }

    return value;
  },
};