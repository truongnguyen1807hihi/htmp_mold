frappe.query_reports["Khuon Den Han Bao Duong"] = {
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
                "Khuôn mới",
                "Khuôn MP",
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
            fieldname: "loai_den_han",
            label: __("Loại đến hạn"),
            fieldtype: "Select",
            options: [
                "",
                "Theo shot",
                "Theo ngày",
            ],
        },
    ],

    onload(report) {
        report.page.add_inner_button(
            __("Tạo phiếu bảo dưỡng"),
            () => {
                const maKhuon =
                    report.get_filter_value("ma_khuon");

                if (!maKhuon) {
                    frappe.msgprint({
                        title: __("Chưa chọn khuôn"),
                        message:
                            "Chọn Mã khuôn trong bộ lọc trước khi tạo phiếu.",
                        indicator: "orange",
                    });

                    return;
                }

                frappe.route_options = {
                    ma_khuon: maKhuon,
                };

                frappe.new_doc(
                    "Phieu Bao Duong Khuon"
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

        if (column.fieldname === "muc_do") {
            if (data.muc_do === "Quá hạn") {
                return `
                    <span class="indicator-pill red">
                        ${__("Quá hạn")}
                    </span>
                `;
            }

            return `
                <span class="indicator-pill orange">
                    ${__("Đến hạn")}
                </span>
            `;
        }

        if (
            column.fieldname === "shot_qua_han"
            && Number(data.shot_qua_han || 0) > 0
        ) {
            return `
                <strong style="color: var(--red-600);">
                    ${value}
                </strong>
            `;
        }

        if (
            column.fieldname === "so_ngay_qua_han"
            && Number(data.so_ngay_qua_han || 0) > 0
        ) {
            return `
                <strong style="color: var(--red-600);">
                    ${value}
                </strong>
            `;
        }

        if (
            column.fieldname === "ly_do_den_han"
        ) {
            return `
                <strong>
                    ${value}
                </strong>
            `;
        }

        return value;
    },
};