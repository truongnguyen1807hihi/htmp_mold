frappe.query_reports["Bao Duong Dang Thuc Hien"] = {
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
      fieldname: "loai_bao_duong",
      label: __("Loại bảo dưỡng"),
      fieldtype: "Data",
    },
    {
      fieldname: "nguoi_thuc_hien",
      label: __("Người thực hiện"),
      fieldtype: "Data",
    },
  ],

  onload(report) {
    report.page.add_inner_button(
      __("Tạo phiếu bảo dưỡng"),
      () => {
        const maKhuon =
          report.get_filter_value("ma_khuon");

        frappe.route_options = maKhuon
          ? { ma_khuon: maKhuon }
          : {};

        frappe.new_doc("Phieu Bao Duong Khuon");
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
      "so_ngay_thuc_hien"
    ) {
      const days = Number(
        data.so_ngay_thuc_hien || 0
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

    if (column.fieldname === "ket_qua_tong") {
      const result = data.ket_qua_tong || "";

      if (result === "Đạt") {
        return `
          <span class="indicator-pill green">
            ${__("Đạt")}
          </span>
        `;
      }

      if (result === "Theo dõi") {
        return `
          <span class="indicator-pill orange">
            ${__("Theo dõi")}
          </span>
        `;
      }

      return `
        <span class="indicator-pill gray">
          ${__("Chưa hoàn tất kiểm tra")}
        </span>
      `;
    }

    if (column.fieldname === "trang_thai") {
      return `
        <span class="indicator-pill orange">
          ${frappe.utils.escape_html(
            data.trang_thai || "Đang thực hiện"
          )}
        </span>
      `;
    }

    if (
      column.fieldname === "vi_tri_khuon" &&
      !data.vi_tri_khuon
    ) {
      return `
        <span class="indicator-pill red">
          ${__("Chưa có vị trí")}
        </span>
      `;
    }

    return value;
  },
};