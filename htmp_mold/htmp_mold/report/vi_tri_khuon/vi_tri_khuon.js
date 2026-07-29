frappe.query_reports["Vi Tri Khuon"] = {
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
    },
    {
      fieldname: "trang_thai",
      label: __("Trạng thái"),
      fieldtype: "Select",
      options: [
        "",
        "Hoạt động",
        "Đang sửa",
        "Chờ bảo dưỡng",
        "Hủy",
      ],
    },
    {
      fieldname: "vi_tri_khuon",
      label: __("Vị trí"),
      fieldtype: "Data",
      description: __(
        "Nhập một phần nội dung vị trí cần tìm."
      ),
    },
    {
      fieldname: "chi_hien_thieu_vi_tri",
      label: __("Chỉ hiện thiếu vị trí"),
      fieldtype: "Check",
      default: 0,
    },
  ],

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
      column.fieldname === "vi_tri_khuon" &&
      !data.vi_tri_khuon
    ) {
      return `
        <span class="indicator-pill red">
          ${__("Chưa có vị trí")}
        </span>
      `;
    }

    if (column.fieldname === "trang_thai") {
      const style =
        data.trang_thai === "Hoạt động"
          ? "green"
          : data.trang_thai === "Đang sửa"
            ? "red"
            : data.trang_thai === "Chờ bảo dưỡng"
              ? "orange"
              : "gray";

      return `
        <span class="indicator-pill ${style}">
          ${frappe.utils.escape_html(
            data.trang_thai || "Chưa xác định"
          )}
        </span>
      `;
    }

    return value;
  },

  onload(report) {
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
};