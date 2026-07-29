const TOOLING_DASHBOARD_METHOD =
    "htmp_mold.htmp_mold.page.tooling_dashboard.tooling_dashboard.get_dashboard_data";


frappe.pages["tooling-dashboard"].on_page_load = function (wrapper) {
    frappe.ui.make_app_page({
        parent: wrapper,
        title: "",
        single_column: true,
    });

    prepare_tooling_dashboard_fullscreen(wrapper);
    load_tooling_dashboard(wrapper);
};


frappe.pages["tooling-dashboard"].on_page_show = function (wrapper) {
    prepare_tooling_dashboard_fullscreen(wrapper);
    load_tooling_dashboard(wrapper);
};


function prepare_tooling_dashboard_fullscreen(wrapper) {
    const $wrapper = $(wrapper);

    $wrapper.addClass("tooling-dashboard-page");
    $wrapper.find(".page-head").hide();

    /*
     * Frappe Desk dùng nhiều lớp container có max-width mặc định.
     * Gỡ giới hạn bằng inline style để dashboard luôn chiếm toàn bộ
     * chiều ngang, kể cả khi theme hoặc bản Frappe thay đổi specificity.
     */
    $wrapper
        .find([
            ".page-container",
            ".page-body",
            ".page-body > .container",
            ".page-body .container",
            ".layout-main",
            ".layout-main-section-wrapper",
            ".layout-main-section",
        ].join(","))
        .css({
            width: "100%",
            maxWidth: "none",
            marginLeft: 0,
            marginRight: 0,
            paddingLeft: 0,
            paddingRight: 0,
        });

    $wrapper
        .find([
            ".layout-main",
            ".layout-main-section-wrapper",
            ".layout-main-section",
        ].join(","))
        .css({
            flex: "1 1 100%",
        });
}


async function load_tooling_dashboard(wrapper) {
    const $main = $(wrapper).find(".layout-main-section");

    if (!$main.length) {
        return;
    }

    render_loading($main);

    try {
        const response = await frappe.call({
            method: TOOLING_DASHBOARD_METHOD,
            freeze: false,
        });

        const data = response.message;

        if (!data) {
            throw new Error("Backend không trả về dữ liệu dashboard.");
        }

        render_tooling_dashboard($main, data);
    } catch (error) {
        console.error("Lỗi tải Tooling Dashboard:", error);
        render_error($main, get_server_error_message(error));
    }
}


function render_loading($main) {
    $main.html(`
        ${get_dashboard_styles()}
        <div class="th-state-card">
            <div class="th-spinner"></div>
            <strong>Đang tải Tooling Control Center</strong>
            <span>Đang tổng hợp dữ liệu khuôn...</span>
        </div>
    `);
}


function render_error($main, message) {
    $main.html(`
        ${get_dashboard_styles()}
        <div class="th-state-card th-state-error">
            <strong>Không thể tải dashboard</strong>
            <span>${escape_html(message)}</span>
            <button type="button" class="th-retry-button" onclick="location.reload()">
                Tải lại
            </button>
        </div>
    `);
}


function render_tooling_dashboard($main, data) {
    const mp = data.mp || {};
    const mpKpis = mp.kpis || {};

    const development = data.development || {};
    const developmentKpis = development.kpis || {};

    const html = `
        ${get_dashboard_styles()}

        <div class="th-dashboard">
            ${render_topbar(mpKpis, developmentKpis)}

            <main class="th-workspace">
                <section class="th-zone th-zone-primary">
                    ${render_section_header({
                        eyebrow: "MASS PRODUCTION",
                        title: "Khuôn MP",
                        description: "Tình trạng vận hành, lỗi, bảo dưỡng và vị trí khuôn",
                        action: "mp-list",
                        actionLabel: "Mở danh sách",
                    })}

                    <div class="th-kpi-grid th-kpi-grid-mp">
                        ${render_metric_card({
                            label: "Tổng khuôn MP",
                            value: format_integer(mpKpis.total_tooling),
                            helper: "Hồ sơ đang quản lý",
                            tone: "blue",
                            icon: "tooling",
                            action: "mp-list",
                        })}

                        ${render_metric_card({
                            label: "Khuôn NG đang mở",
                            value: format_integer(mpKpis.ng_tooling),
                            helper: "Yêu cầu sửa chưa đóng",
                            tone: Number(mpKpis.ng_tooling || 0) > 0 ? "red" : "green",
                            icon: "alert",
                            action: "repair",
                        })}

                        ${render_metric_card({
                            label: "Tỷ lệ NG",
                            value: format_percent(mpKpis.ng_rate),
                            helper: "NG đang mở / tổng MP",
                            tone: Number(mpKpis.ng_rate || 0) > 0 ? "orange" : "green",
                            icon: "percent",
                            action: "repair",
                        })}

                        ${render_metric_card({
                            label: "NG vẫn chạy được",
                            value: format_optional_integer(
                                mpKpis.ng_can_run,
                                mpKpis.ng_run_classification_available
                            ),
                            helper: mpKpis.ng_run_classification_available
                                ? "Có thể tiếp tục sản xuất"
                                : "Chưa có dữ liệu phân loại",
                            tone: "amber",
                            icon: "play",
                        })}

                        ${render_metric_card({
                            label: "NG phải dừng",
                            value: format_optional_integer(
                                mpKpis.ng_cannot_run,
                                mpKpis.ng_run_classification_available
                            ),
                            helper: mpKpis.ng_run_classification_available
                                ? "Cần dừng để xử lý"
                                : "Chưa có dữ liệu phân loại",
                            tone: "red",
                            icon: "stop",
                        })}
                    </div>

                    <div class="th-status-strip">
                        ${render_status_item({
                            label: "Đến hạn bảo dưỡng",
                            value: format_integer(mpKpis.maintenance_due),
                            tone: Number(mpKpis.maintenance_due || 0) > 0 ? "orange" : "green",
                            icon: "clock",
                            action: "maintenance",
                        })}

                        ${render_status_item({
                            label: "Đang bảo dưỡng",
                            value: format_integer(mpKpis.maintenance_in_progress),
                            tone: "purple",
                            icon: "wrench",
                            action: "maintenance-list",
                        })}

                        ${render_status_item({
                            label: "Thiếu vị trí",
                            value: format_integer(mpKpis.missing_location),
                            tone: Number(mpKpis.missing_location || 0) > 0 ? "red" : "green",
                            icon: "location",
                            action: "location",
                        })}
                    </div>

                    <div class="th-analysis-grid">
                        ${render_vertical_bar_panel({
                            title: "Nhóm lỗi phát sinh nhiều",
                            subtitle: "Top loại lỗi theo yêu cầu sửa chữa",
                            rows: mp.top_error_categories || [],
                            labelKey: "label",
                            valueKey: "total",
                            tone: "red",
                            maxRows: 6,
                            emptyText: "Chưa có dữ liệu lỗi khuôn.",
                        })}

                        ${render_vertical_bar_panel({
                            title: "Khuôn phát sinh lỗi nhiều",
                            subtitle: "Số lần mở yêu cầu sửa",
                            rows: mp.top_error_tooling || [],
                            labelGetter: (row) => {
                                const code = row.ma_khuon || row.name || "";
                                const name = row.ten_khuon || "";
                                return name ? `${code} · ${name}` : code;
                            },
                            valueKey: "total",
                            tone: "orange",
                            maxRows: 6,
                            emptyText: "Chưa có dữ liệu khuôn phát sinh lỗi.",
                            rowAction: "open-mold",
                            rowNameKey: "ma_khuon",
                        })}
                    </div>
                </section>

                <aside class="th-zone th-zone-secondary">
                    ${render_section_header({
                        eyebrow: "DEVELOPMENT",
                        title: "Khuôn mới",
                        description: "Tiến độ phát triển và các khuôn cần chú ý",
                        action: "new-list",
                        actionLabel: "Danh sách",
                        compact: true,
                    })}

                    <div class="th-kpi-grid th-kpi-grid-development">
                        ${render_metric_card({
                            label: "Tổng khuôn mới",
                            value: format_integer(developmentKpis.total_tooling),
                            helper: "Đang theo dõi",
                            tone: "blue",
                            icon: "tooling",
                            action: "new-list",
                            compact: true,
                        })}

                        ${render_metric_card({
                            label: "Đúng kế hoạch",
                            value: format_schedule_value(
                                developmentKpis.on_time_total,
                                developmentKpis.schedule_available
                            ),
                            helper: format_schedule_percent(
                                developmentKpis.on_time_rate,
                                developmentKpis.schedule_available
                            ),
                            tone: "green",
                            icon: "check",
                            compact: true,
                        })}

                        ${render_metric_card({
                            label: "Bị chậm",
                            value: format_schedule_value(
                                developmentKpis.delay_total,
                                developmentKpis.schedule_available
                            ),
                            helper: format_schedule_percent(
                                developmentKpis.delay_rate,
                                developmentKpis.schedule_available
                            ),
                            tone: Number(developmentKpis.delay_total || 0) > 0 ? "red" : "green",
                            icon: "delay",
                            compact: true,
                        })}
                    </div>

                    <div class="th-secondary-panels">
                        ${render_ranking_panel({
                            title: "Thử nhiều lần nhất",
                            subtitle: "Khuôn có số lần thử cao",
                            rows: development.top_trial_tooling || [],
                            labelGetter: (row) => {
                                const code = row.ma_khuon || row.name || "";
                                const name = row.ten_khuon || row.label || "";
                                return name && name !== code ? `${code} · ${name}` : code;
                            },
                            valueKey: "total",
                            tone: "purple",
                            maxRows: 5,
                            emptyText: "Chưa có dữ liệu thử khuôn.",
                            rowAction: "open-mold",
                            rowNameKey: "ma_khuon",
                            compact: true,
                        })}

                        ${render_ranking_panel({
                            title: "Khuôn đang bị chậm",
                            subtitle: developmentKpis.schedule_available
                                ? "Số ngày chậm so với kế hoạch"
                                : "Chưa có dữ liệu kế hoạch",
                            rows: development.delayed_tooling || [],
                            labelGetter: (row) => {
                                const code = row.ma_khuon || row.name || "";
                                const name = row.ten_khuon || "";
                                return name ? `${code} · ${name}` : code;
                            },
                            valueGetter: (row) => Number(
                                row.delay_days || row.so_ngay_cham || 0
                            ),
                            valueSuffix: " ngày",
                            tone: "red",
                            maxRows: 5,
                            emptyText: developmentKpis.schedule_available
                                ? "Không có khuôn bị chậm."
                                : "Chưa có field ngày kế hoạch và ngày hoàn thành.",
                            rowAction: "open-mold",
                            rowNameKey: "ma_khuon",
                            compact: true,
                        })}
                    </div>
                </aside>
            </main>
        </div>
    `;

    $main.html(html);
    bind_tooling_dashboard_events($main);
}

function render_topbar(mpKpis, developmentKpis) {
    return `
        <header class="th-topbar">
            <div class="th-brand">
                <div class="th-brand-mark">HTMP</div>
                <div>
                    <div class="th-brand-title">HỒ SƠ KHUÔN HTMP</div>
                    <div class="th-brand-subtitle">Tổng quan vận hành khuôn theo thời gian thực</div>
                </div>
            </div>

            <nav class="th-quick-nav" aria-label="Điều hướng nhanh">
                ${render_nav_button("Tổng quan", "dashboard", "dashboard")}
                ${render_nav_button("Khuôn MP", "mp-list", "tooling")}
                ${render_nav_button("Bảo dưỡng", "maintenance", "wrench")}
                ${render_nav_button("Sửa chữa", "repair", "repair")}
                ${render_nav_button("Vị trí", "location", "location")}
                ${render_nav_button("Khuôn mới", "new-list", "spark")}
                ${render_nav_button("Vấn đề", "new-problem", "alert")}
            </nav>

            <div class="th-topbar-summary">
                <span><strong>${format_integer(mpKpis.total_tooling)}</strong> MP</span>
                <span class="th-topbar-divider"></span>
                <span><strong>${format_integer(developmentKpis.total_tooling)}</strong> mới</span>
            </div>
        </header>
    `;
}


function render_nav_button(label, action, icon) {
    const activeClass = action === "dashboard" ? "th-nav-active" : "";

    return `
        <button
            type="button"
            class="th-nav-button ${activeClass}"
            data-action="${escape_html(action)}"
            title="${escape_html(label)}"
        >
            ${render_icon(icon)}
            <span>${escape_html(label)}</span>
        </button>
    `;
}


function render_section_header({
    eyebrow,
    title,
    description,
    action,
    actionLabel,
    compact = false,
}) {
    return `
        <div class="th-section-header ${compact ? "th-section-header-compact" : ""}">
            <div class="th-section-copy">
                <div class="th-eyebrow">${escape_html(eyebrow)}</div>
                <div class="th-section-title-row">
                    <h2>${escape_html(title)}</h2>
                    <span class="th-live-dot"><i></i> Live</span>
                </div>
                <p>${escape_html(description)}</p>
            </div>

            <button
                type="button"
                class="th-text-button"
                data-action="${escape_html(action)}"
            >
                ${escape_html(actionLabel)}
                ${render_icon("arrow")}
            </button>
        </div>
    `;
}


function render_metric_card({
    label,
    value,
    helper,
    tone = "blue",
    icon = "tooling",
    action = "",
    compact = false,
}) {
    const actionAttribute = action
        ? `data-action="${escape_html(action)}"`
        : "";

    return `
        <article
            class="th-metric-card th-tone-${escape_html(tone)} ${
                action ? "th-clickable" : ""
            } ${compact ? "th-metric-compact" : ""}"
            ${actionAttribute}
        >
            <div class="th-metric-top">
                <span class="th-metric-icon">${render_icon(icon)}</span>
                ${action ? `<span class="th-card-arrow">${render_icon("arrow")}</span>` : ""}
            </div>
            <div class="th-metric-value">${escape_html(value)}</div>
            <div class="th-metric-label">${escape_html(label)}</div>
            <div class="th-metric-helper">${escape_html(helper || "")}</div>
        </article>
    `;
}


function render_status_item({ label, value, tone, icon, action = "" }) {
    const actionAttribute = action
        ? `data-action="${escape_html(action)}"`
        : "";

    return `
        <button
            type="button"
            class="th-status-item th-status-${escape_html(tone)}"
            ${actionAttribute}
        >
            <span class="th-status-icon">${render_icon(icon)}</span>
            <span class="th-status-copy">
                <small>${escape_html(label)}</small>
                <strong>${escape_html(value)}</strong>
            </span>
            <span class="th-status-arrow">${render_icon("arrow")}</span>
        </button>
    `;
}


function render_vertical_bar_panel({
    title,
    subtitle,
    rows,
    labelKey = "label",
    labelGetter = null,
    valueKey = "total",
    valueGetter = null,
    valueSuffix = "",
    tone = "blue",
    maxRows = 6,
    emptyText = "Chưa có dữ liệu.",
    rowAction = "",
    rowNameKey = "",
    compact = false,
}) {
    const normalizedRows = Array.isArray(rows) ? rows.slice(0, maxRows) : [];

    if (!normalizedRows.length) {
        return render_empty_panel(title, subtitle, emptyText, compact);
    }

    const chartRows = normalizedRows.map((row) => {
        const label = labelGetter
            ? labelGetter(row)
            : row[labelKey] || "Chưa xác định";

        const value = valueGetter
            ? Number(valueGetter(row) || 0)
            : Number(row[valueKey] || 0);

        return {
            row,
            label: String(label || "Chưa xác định"),
            value: Math.max(value, 0),
        };
    });

    const maxValue = Math.max(
        ...chartRows.map((item) => item.value),
        1
    );

    const columnHtml = chartRows
        .map((item, index) => {
            const height = item.value > 0
                ? Math.max((item.value / maxValue) * 100, 8)
                : 0;

            const actionValue = rowNameKey
                ? item.row[rowNameKey] || item.row.name || ""
                : "";

            const actionAttributes = rowAction && actionValue
                ? `data-row-action="${escape_html(rowAction)}" data-row-name="${escape_html(actionValue)}"`
                : "";

            const tooltip = `${item.label}: ${format_integer(item.value)}${valueSuffix}`;

            return `
                <div
                    class="th-column-item ${actionAttributes ? "th-column-clickable" : ""}"
                    ${actionAttributes}
                    title="${escape_html(tooltip)}"
                    role="${actionAttributes ? "button" : "img"}"
                    tabindex="${actionAttributes ? "0" : "-1"}"
                    aria-label="${escape_html(tooltip)}"
                >
                    <span class="th-column-value">
                        ${format_integer(item.value)}${escape_html(valueSuffix)}
                    </span>

                    <span class="th-column-plot">
                        <span
                            class="th-column-bar th-column-bar-${escape_html(tone)}"
                            style="height:${height}%"
                        ></span>
                    </span>

                    <span class="th-column-label">
                        ${escape_html(item.label)}
                    </span>

                    <span class="th-column-rank">
                        ${String(index + 1).padStart(2, "0")}
                    </span>
                </div>
            `;
        })
        .join("");

    return `
        <article class="th-panel th-column-panel ${compact ? "th-panel-compact" : ""}">
            <div class="th-panel-header">
                <div>
                    <h3>${escape_html(title)}</h3>
                    <p>${escape_html(subtitle)}</p>
                </div>
                <span class="th-panel-menu">${render_icon("dots")}</span>
            </div>

            <div
                class="th-column-chart"
                style="--th-column-count:${chartRows.length}"
            >
                <div class="th-column-grid-lines" aria-hidden="true">
                    <span></span>
                    <span></span>
                    <span></span>
                    <span></span>
                </div>

                <div class="th-column-items">
                    ${columnHtml}
                </div>
            </div>
        </article>
    `;
}


function render_ranking_panel({
    title,
    subtitle,
    rows,
    labelKey = "label",
    labelGetter = null,
    valueKey = "total",
    valueGetter = null,
    valueSuffix = "",
    tone = "blue",
    maxRows = 6,
    emptyText = "Chưa có dữ liệu.",
    rowAction = "",
    rowNameKey = "",
    compact = false,
}) {
    const normalizedRows = Array.isArray(rows) ? rows.slice(0, maxRows) : [];

    if (!normalizedRows.length) {
        return render_empty_panel(title, subtitle, emptyText, compact);
    }

    const values = normalizedRows.map((row) =>
        valueGetter
            ? Number(valueGetter(row) || 0)
            : Number(row[valueKey] || 0)
    );

    const maxValue = Math.max(...values, 1);

    const rowHtml = normalizedRows
        .map((row, index) => {
            const label = labelGetter
                ? labelGetter(row)
                : row[labelKey] || "Chưa xác định";

            const value = valueGetter
                ? Number(valueGetter(row) || 0)
                : Number(row[valueKey] || 0);

            const width = Math.max((value / maxValue) * 100, value > 0 ? 6 : 0);
            const actionValue = rowNameKey
                ? row[rowNameKey] || row.name || ""
                : "";

            const actionAttributes = rowAction && actionValue
                ? `data-row-action="${escape_html(rowAction)}" data-row-name="${escape_html(actionValue)}"`
                : "";

            return `
                <div
                    class="th-ranking-row ${actionAttributes ? "th-ranking-clickable" : ""}"
                    ${actionAttributes}
                    title="${escape_html(label)}"
                >
                    <span class="th-ranking-index">${String(index + 1).padStart(2, "0")}</span>
                    <div class="th-ranking-content">
                        <div class="th-ranking-line">
                            <span class="th-ranking-label">${escape_html(label)}</span>
                            <strong>${format_integer(value)}${escape_html(valueSuffix)}</strong>
                        </div>
                        <div class="th-ranking-track">
                            <div
                                class="th-ranking-bar th-bar-${escape_html(tone)}"
                                style="width:${width}%"
                            ></div>
                        </div>
                    </div>
                </div>
            `;
        })
        .join("");

    return `
        <article class="th-panel ${compact ? "th-panel-compact" : ""}">
            <div class="th-panel-header">
                <div>
                    <h3>${escape_html(title)}</h3>
                    <p>${escape_html(subtitle)}</p>
                </div>
                <span class="th-panel-menu">${render_icon("dots")}</span>
            </div>
            <div class="th-ranking-list">${rowHtml}</div>
        </article>
    `;
}


function render_empty_panel(title, subtitle, emptyText, compact = false) {
    return `
        <article class="th-panel ${compact ? "th-panel-compact" : ""}">
            <div class="th-panel-header">
                <div>
                    <h3>${escape_html(title)}</h3>
                    <p>${escape_html(subtitle)}</p>
                </div>
            </div>
            <div class="th-empty-state">
                ${render_icon("inbox")}
                <span>${escape_html(emptyText)}</span>
            </div>
        </article>
    `;
}


function render_icon(name) {
    const icons = {
        tooling: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3h8l1 3h3v5l-2 1v6a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3v-6l-2-1V6h3l1-3Zm1.5 3-.7 2H6v1.8l2 1V18a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-7.2l2-1V8h-2.8l-.7-2h-5Z"/></svg>`,
        alert: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 1.8 20h20.4L12 2Zm0 4 6.7 12H5.3L12 6Zm-1 3v5h2V9h-2Zm0 6.5v2h2v-2h-2Z"/></svg>`,
        percent: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6.4 19 11-14 1.6 1.2-11 14L6.4 19ZM7 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6Zm0 2a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm10 8a3 3 0 1 1 0 6 3 3 0 0 1 0-6Zm0 2a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z"/></svg>`,
        play: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7L8 5Zm2 3.6 5.2 3.4-5.2 3.4V8.6Z"/></svg>`,
        stop: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14v14H5V5Zm2 2v10h10V7H7Z"/></svg>`,
        clock: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16Zm-1 3v6h5v-2h-3V7h-2Z"/></svg>`,
        wrench: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4l-3 3-3-3 3-3ZM9 11l1.6 1.6L6 17.2 5.8 17l4.6-4.6L9 11Zm7.7-1.3a3 3 0 0 1-4.9 3.2l-2.6 2.6A3 3 0 0 1 12.1 8l2.6 2.6 2-2Z"/></svg>`,
        repair: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m13.5 2 1 3 3 1 2-2 1.5 1.5-2 2 1 3 3 1v2l-3 1-1 3 2 2-1.5 1.5-2-2-3 1-1 3h-2l-1-3-3-1-2 2L4.5 19l2-2-1-3-3-1v-2l3-1 1-3-2-2L6 3.5l2 2 3-1 1-3h1.5ZM12.5 8A4.5 4.5 0 1 0 17 12.5 4.5 4.5 0 0 0 12.5 8Zm0 2A2.5 2.5 0 1 1 10 12.5 2.5 2.5 0 0 1 12.5 10Z"/></svg>`,
        location: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Zm0 2a5 5 0 0 1 5 5c0 3.2-3.4 8-5 10.1C10.4 17 7 12.2 7 9a5 5 0 0 1 5-5Zm0 2.5A2.5 2.5 0 1 0 12 11a2.5 2.5 0 0 0 0-5Zm0 2a.5.5 0 1 1-.5.5.5.5 0 0 1 .5-.5Z"/></svg>`,
        check: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 17.5 4 12l1.5-1.5 4 4 9-9L20 7 9.5 17.5Z"/></svg>`,
        delay: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 9.5 13h-2.2A8 8 0 1 1 20 12h-3l4 4 4-4h-3A10 10 0 0 0 12 2Zm-1 5v6h5v-2h-3V7h-2Z"/></svg>`,
        spark: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 1.5 5.5L19 9l-5.5 1.5L12 16l-1.5-5.5L5 9l5.5-1.5L12 2Zm7 12 .8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8L19 14ZM5 15l1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3Z"/></svg>`,
        arrow: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m13.5 5 7 7-7 7-1.4-1.4 4.6-4.6H4v-2h12.7l-4.6-4.6L13.5 5Z"/></svg>`,
        dots: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z"/></svg>`,
        inbox: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h16l2 9v8H2v-8l2-9Zm1.6 2L4.3 11H9l1 2h4l1-2h4.7l-1.3-6H5.6ZM4 13v5h16v-5h-3.8l-1 2H8.8l-1-2H4Z"/></svg>`,
    };

    return icons[name] || icons.tooling;
}


function bind_tooling_dashboard_events($main) {
    $main
        .find("[data-action]")
        .off(".tooling_dashboard")
        .on("click.tooling_dashboard", function () {
            handle_tooling_dashboard_action($(this).attr("data-action"));
        });

    $main
        .find("[data-row-action]")
        .off(".tooling_dashboard_row")
        .on("click.tooling_dashboard_row", function () {
            const action = $(this).attr("data-row-action");
            const name = $(this).attr("data-row-name");

            handle_tooling_dashboard_row_action(action, name);
        })
        .on("keydown.tooling_dashboard_row", function (event) {
            if (event.key !== "Enter" && event.key !== " ") {
                return;
            }

            event.preventDefault();

            const action = $(this).attr("data-row-action");
            const name = $(this).attr("data-row-name");

            handle_tooling_dashboard_row_action(action, name);
        });
}


function handle_tooling_dashboard_action(action) {
    if (!action || action === "dashboard") {
        return;
    }

    if (action === "mp-list") {
        frappe.route_options = { stage: "Khuôn MP" };
        frappe.set_route("List", "Ho So Khuon");
        return;
    }

   if (action === "maintenance") {
    frappe.set_route(
        "query-report",
        "Khuon Den Han Bao Duong"
    );
    return;
}

    if (action === "maintenance-list") {
        frappe.route_options = { trang_thai: "Đang thực hiện" };
        frappe.set_route("List", "Phieu Bao Duong Khuon");
        return;
    }

    if (action === "repair") {
        frappe.route_options = { stage: "Khuôn MP" };
        frappe.set_route("query-report", "Khuon Dang Sua");
        return;
    }

    if (action === "location") {
        frappe.route_options = { stage: "Khuôn MP" };
        frappe.set_route("query-report", "Vi Tri Khuon");
        return;
    }

    if (action === "new-list") {
        frappe.route_options = { stage: "Khuôn mới" };
        frappe.set_route("List", "Ho So Khuon");
        return;
    }

    if (action === "new-problem") {
        frappe.set_route("List", "Nhat Ky Thu Khuon");
    }
}


function handle_tooling_dashboard_row_action(action, name) {
    if (!action || !name) {
        return;
    }

    if (action === "open-mold") {
        frappe.set_route("Form", "Ho So Khuon", name);
        return;
    }

    if (action === "open-repair") {
        frappe.set_route("Form", "Yeu Cau Sua Khuon", name);
    }
}


function format_integer(value) {
    return new Intl.NumberFormat("vi-VN", {
        maximumFractionDigits: 0,
    }).format(Number(value || 0));
}


function format_percent(value) {
    return `${Number(value || 0).toFixed(1)}%`;
}


function format_optional_integer(value, available) {
    if (!available || value === null || value === undefined) {
        return "—";
    }

    return format_integer(value);
}


function format_schedule_value(value, available) {
    if (!available || value === null || value === undefined) {
        return "—";
    }

    return format_integer(value);
}


function format_schedule_percent(value, available) {
    if (!available || value === null || value === undefined) {
        return "Chưa có dữ liệu";
    }

    return format_percent(value);
}


function get_server_error_message(error) {
    const response = error?.responseJSON || {};

    if (response._server_messages) {
        try {
            return JSON.parse(response._server_messages)
                .map((item) => {
                    try {
                        const parsed = JSON.parse(item);
                        return parsed.message || item;
                    } catch (parseError) {
                        return item;
                    }
                })
                .join("\n");
        } catch (parseError) {
            return response._server_messages;
        }
    }

    return (
        response.exception ||
        response.exc ||
        error?.message ||
        "Không xác định được lỗi server."
    );
}


function escape_html(value) {
    return $("<div>")
        .text(value === null || value === undefined ? "" : String(value))
        .html();
}


function get_dashboard_styles() {
    return `
        <style>
            .tooling-dashboard-page .page-head {
                display: none !important;
            }

            /*
             * Full-screen thật trên Frappe Desk:
             * gỡ max-width của cả page container lẫn Bootstrap container.
             */
            .tooling-dashboard-page,
            .tooling-dashboard-page .page-container,
            .tooling-dashboard-page .page-body,
            .tooling-dashboard-page .page-body > .container,
            .tooling-dashboard-page .page-body .container,
            .tooling-dashboard-page .layout-main,
            .tooling-dashboard-page .layout-main-section-wrapper,
            .tooling-dashboard-page .layout-main-section {
                width: 100% !important;
                max-width: none !important;
                margin: 0 !important;
                padding: 0 !important;
            }

            .tooling-dashboard-page .page-body > .container,
            .tooling-dashboard-page .page-body .container {
                margin-left: 0 !important;
                margin-right: 0 !important;
                padding-left: 0 !important;
                padding-right: 0 !important;
            }

            .tooling-dashboard-page .layout-main,
            .tooling-dashboard-page .layout-main-section-wrapper,
            .tooling-dashboard-page .layout-main-section {
                flex: 1 1 100% !important;
            }

            .th-dashboard {
                --th-bg: #f4f6f9;
                --th-surface: #ffffff;
                --th-surface-muted: #f8fafc;
                --th-border: #e5e9f0;
                --th-border-strong: #d5dbe5;
                --th-text: #182230;
                --th-text-soft: #475467;
                --th-muted: #7a8699;
                --th-brand: #155eef;
                --th-brand-soft: #eff4ff;
                --th-success: #079455;
                --th-success-soft: #ecfdf3;
                --th-warning: #dc6803;
                --th-warning-soft: #fff6ed;
                --th-danger: #d92d20;
                --th-danger-soft: #fef3f2;
                --th-purple: #6941c6;
                --th-purple-soft: #f4f3ff;
                --th-radius: 14px;
                width: 100%;
                max-width: none;
                min-height: calc(100vh - 58px);
                height: calc(100vh - 58px);
                overflow: hidden;
                background: var(--th-bg);
                color: var(--th-text);
                font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
            }

            .th-dashboard *,
            .th-dashboard *::before,
            .th-dashboard *::after {
                box-sizing: border-box;
            }

            .th-dashboard button {
                font: inherit;
            }

            .th-dashboard svg {
                width: 1em;
                height: 1em;
                fill: currentColor;
            }

            .th-topbar {
                display: grid;
                grid-template-columns: minmax(250px, 1fr) auto auto;
                align-items: center;
                gap: 18px;
                min-height: 64px;
                padding: 10px 16px;
                background: var(--th-surface);
                border-bottom: 1px solid var(--th-border);
            }

            .th-brand {
                display: flex;
                align-items: center;
                gap: 11px;
                min-width: 0;
            }

            .th-brand-mark {
                display: grid;
                place-items: center;
                width: 38px;
                height: 38px;
                flex: 0 0 38px;
                color: #ffffff;
                background: linear-gradient(145deg, #155eef, #0040c1);
                border-radius: 11px;
                box-shadow: 0 7px 18px rgba(21, 94, 239, 0.22);
                font-size: 13px;
                font-weight: 850;
                letter-spacing: -0.02em;
            }

            .th-brand-title {
                overflow: hidden;
                color: var(--th-text);
                font-size: 15px;
                font-weight: 780;
                line-height: 1.2;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            .th-brand-subtitle {
                margin-top: 2px;
                overflow: hidden;
                color: var(--th-muted);
                font-size: 9.5px;
                line-height: 1.3;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            .th-quick-nav {
                display: flex;
                align-items: center;
                gap: 3px;
                padding: 3px;
                background: #f2f4f7;
                border: 1px solid #eaecf0;
                border-radius: 11px;
            }

            .th-nav-button {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 5px;
                min-height: 32px;
                padding: 6px 9px;
                color: var(--th-text-soft);
                background: transparent;
                border: 0;
                border-radius: 8px;
                font-size: 9.5px;
                font-weight: 680;
                cursor: pointer;
                transition: 0.16s ease;
                white-space: nowrap;
            }

            .th-nav-button svg {
                font-size: 14px;
            }

            .th-nav-button:hover {
                color: var(--th-text);
                background: rgba(255, 255, 255, 0.82);
            }

            .th-nav-active {
                color: var(--th-brand);
                background: #ffffff;
                box-shadow: 0 1px 3px rgba(16, 24, 40, 0.08);
            }

            .th-topbar-summary {
                display: flex;
                align-items: center;
                gap: 8px;
                color: var(--th-muted);
                font-size: 9.5px;
                white-space: nowrap;
            }

            .th-topbar-summary strong {
                color: var(--th-text);
                font-size: 12px;
            }

            .th-topbar-divider {
                width: 1px;
                height: 20px;
                background: var(--th-border);
            }

            .th-workspace {
                display: grid;
                grid-template-columns: minmax(0, 1.8fr) minmax(330px, 0.92fr);
                gap: 12px;
                height: calc(100% - 64px);
                min-height: 0;
                padding: 12px;
            }

            .th-zone {
                min-width: 0;
                min-height: 0;
                padding: 14px;
                overflow: hidden;
                background: var(--th-surface);
                border: 1px solid var(--th-border);
                border-radius: 16px;
                box-shadow: 0 1px 2px rgba(16, 24, 40, 0.03);
            }

            .th-zone-primary {
                display: grid;
                grid-template-rows: auto auto auto minmax(0, 1fr);
                gap: 11px;
            }

            .th-zone-secondary {
                display: grid;
                grid-template-rows: auto auto minmax(0, 1fr);
                gap: 11px;
                background: #fbfcfe;
            }

            .th-section-header {
                display: flex;
                align-items: flex-start;
                justify-content: space-between;
                gap: 12px;
                min-height: 46px;
            }

            .th-section-copy {
                min-width: 0;
            }

            .th-eyebrow {
                color: var(--th-brand);
                font-size: 8px;
                font-weight: 800;
                letter-spacing: 0.13em;
            }

            .th-section-title-row {
                display: flex;
                align-items: center;
                gap: 8px;
                margin-top: 2px;
            }

            .th-section-title-row h2 {
                margin: 0;
                color: var(--th-text);
                font-size: 19px;
                font-weight: 790;
                letter-spacing: -0.025em;
                line-height: 1.12;
            }

            .th-live-dot {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                padding: 3px 6px;
                color: var(--th-success);
                background: var(--th-success-soft);
                border-radius: 999px;
                font-size: 8px;
                font-weight: 750;
            }

            .th-live-dot i {
                width: 5px;
                height: 5px;
                background: currentColor;
                border-radius: 50%;
                box-shadow: 0 0 0 3px rgba(7, 148, 85, 0.10);
            }

            .th-section-copy p {
                margin: 3px 0 0;
                color: var(--th-muted);
                font-size: 9.5px;
                line-height: 1.35;
            }

            .th-text-button {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                flex: 0 0 auto;
                min-height: 30px;
                padding: 6px 9px;
                color: var(--th-brand);
                background: var(--th-brand-soft);
                border: 1px solid #d1e0ff;
                border-radius: 8px;
                font-size: 9px;
                font-weight: 720;
                cursor: pointer;
                transition: 0.15s ease;
            }

            .th-text-button:hover {
                transform: translateY(-1px);
                border-color: #84adff;
            }

            .th-text-button svg {
                font-size: 12px;
            }

            .th-kpi-grid {
                display: grid;
                gap: 8px;
            }

            .th-kpi-grid-mp {
                grid-template-columns: repeat(5, minmax(0, 1fr));
            }

            .th-kpi-grid-development {
                grid-template-columns: repeat(3, minmax(0, 1fr));
            }

            .th-metric-card {
                --tone: var(--th-brand);
                --tone-soft: var(--th-brand-soft);
                position: relative;
                min-width: 0;
                min-height: 105px;
                padding: 10px;
                overflow: hidden;
                background: var(--th-surface);
                border: 1px solid var(--th-border);
                border-radius: 12px;
                transition: 0.16s ease;
            }

            .th-metric-card::after {
                content: "";
                position: absolute;
                inset: auto -25px -35px auto;
                width: 75px;
                height: 75px;
                background: var(--tone-soft);
                border-radius: 50%;
                opacity: 0.75;
                pointer-events: none;
            }

            .th-clickable {
                cursor: pointer;
            }

            .th-clickable:hover {
                border-color: var(--th-border-strong);
                box-shadow: 0 7px 20px rgba(16, 24, 40, 0.07);
                transform: translateY(-2px);
            }

            .th-tone-blue { --tone: var(--th-brand); --tone-soft: var(--th-brand-soft); }
            .th-tone-green { --tone: var(--th-success); --tone-soft: var(--th-success-soft); }
            .th-tone-orange,
            .th-tone-amber { --tone: var(--th-warning); --tone-soft: var(--th-warning-soft); }
            .th-tone-red { --tone: var(--th-danger); --tone-soft: var(--th-danger-soft); }
            .th-tone-purple { --tone: var(--th-purple); --tone-soft: var(--th-purple-soft); }

            .th-metric-top {
                display: flex;
                align-items: center;
                justify-content: space-between;
                position: relative;
                z-index: 1;
            }

            .th-metric-icon {
                display: grid;
                place-items: center;
                width: 25px;
                height: 25px;
                color: var(--tone);
                background: var(--tone-soft);
                border-radius: 8px;
                font-size: 14px;
            }

            .th-card-arrow {
                color: #98a2b3;
                font-size: 12px;
            }

            .th-metric-value {
                position: relative;
                z-index: 1;
                margin-top: 7px;
                overflow: hidden;
                color: var(--th-text);
                font-size: clamp(20px, 2.05vw, 28px);
                font-weight: 800;
                letter-spacing: -0.035em;
                line-height: 1;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            .th-metric-label {
                position: relative;
                z-index: 1;
                margin-top: 5px;
                overflow: hidden;
                color: var(--th-text-soft);
                font-size: 9.5px;
                font-weight: 690;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            .th-metric-helper {
                position: relative;
                z-index: 1;
                margin-top: 2px;
                overflow: hidden;
                color: var(--th-muted);
                font-size: 8px;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            .th-metric-compact {
                min-height: 100px;
            }

            .th-metric-compact .th-metric-value {
                font-size: 24px;
            }

            .th-status-strip {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 8px;
            }

            .th-status-item {
                --status-color: var(--th-brand);
                display: grid;
                grid-template-columns: 30px minmax(0, 1fr) 16px;
                align-items: center;
                gap: 8px;
                min-width: 0;
                min-height: 47px;
                padding: 7px 9px;
                color: var(--th-text);
                background: var(--th-surface-muted);
                border: 1px solid var(--th-border);
                border-radius: 10px;
                text-align: left;
                cursor: pointer;
                transition: 0.15s ease;
            }

            .th-status-item:hover {
                background: #ffffff;
                border-color: var(--th-border-strong);
            }

            .th-status-green { --status-color: var(--th-success); }
            .th-status-orange { --status-color: var(--th-warning); }
            .th-status-red { --status-color: var(--th-danger); }
            .th-status-purple { --status-color: var(--th-purple); }

            .th-status-icon {
                display: grid;
                place-items: center;
                width: 28px;
                height: 28px;
                color: var(--status-color);
                background: #ffffff;
                border: 1px solid var(--th-border);
                border-radius: 8px;
                font-size: 14px;
            }

            .th-status-copy {
                display: flex;
                align-items: baseline;
                justify-content: space-between;
                gap: 8px;
                min-width: 0;
            }

            .th-status-copy small {
                overflow: hidden;
                color: var(--th-text-soft);
                font-size: 8.5px;
                font-weight: 650;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            .th-status-copy strong {
                flex: 0 0 auto;
                color: var(--status-color);
                font-size: 17px;
                font-weight: 800;
            }

            .th-status-arrow {
                color: #98a2b3;
                font-size: 11px;
            }

            .th-analysis-grid {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 9px;
                min-height: 0;
            }

            .th-secondary-panels {
                display: grid;
                grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
                gap: 9px;
                min-height: 0;
            }

            .th-panel {
                display: grid;
                grid-template-rows: auto minmax(0, 1fr);
                min-width: 0;
                min-height: 0;
                padding: 11px;
                overflow: hidden;
                background: var(--th-surface);
                border: 1px solid var(--th-border);
                border-radius: 12px;
            }

            .th-panel-header {
                display: flex;
                align-items: flex-start;
                justify-content: space-between;
                gap: 10px;
                padding-bottom: 8px;
                border-bottom: 1px solid #eef1f5;
            }

            .th-panel-header h3 {
                margin: 0;
                color: var(--th-text);
                font-size: 11px;
                font-weight: 750;
                line-height: 1.25;
            }

            .th-panel-header p {
                margin: 2px 0 0;
                color: var(--th-muted);
                font-size: 8px;
                line-height: 1.3;
            }

            .th-panel-menu {
                display: grid;
                place-items: center;
                width: 22px;
                height: 22px;
                color: #98a2b3;
                font-size: 13px;
            }

            .th-column-panel {
                min-height: 0;
            }

            .th-column-chart {
                position: relative;
                min-width: 0;
                min-height: 0;
                padding: 12px 5px 0;
                overflow: hidden;
            }

            .th-column-grid-lines {
                position: absolute;
                inset: 30px 7px 39px;
                display: grid;
                grid-template-rows: repeat(4, minmax(0, 1fr));
                pointer-events: none;
            }

            .th-column-grid-lines span {
                border-top: 1px dashed #e8ecf2;
            }

            .th-column-grid-lines span:last-child {
                border-bottom: 1px solid #d7dde7;
            }

            .th-column-items {
                position: relative;
                z-index: 1;
                display: grid;
                grid-template-columns:
                    repeat(var(--th-column-count), minmax(42px, 1fr));
                align-items: stretch;
                gap: clamp(5px, 1.2vw, 13px);
                width: 100%;
                height: 100%;
                min-height: 0;
            }

            .th-column-item {
                position: relative;
                display: grid;
                grid-template-rows: 19px minmax(92px, 1fr) 31px;
                align-items: end;
                min-width: 0;
                padding: 0 2px;
                color: inherit;
                background: transparent;
                border: 0;
                border-radius: 8px;
                outline: none;
            }

            .th-column-clickable {
                cursor: pointer;
                transition:
                    background 0.16s ease,
                    transform 0.16s ease;
            }

            .th-column-clickable:hover,
            .th-column-clickable:focus-visible {
                background: var(--th-surface-muted);
                transform: translateY(-1px);
            }

            .th-column-value {
                display: block;
                overflow: hidden;
                color: var(--th-text);
                font-size: 9px;
                font-weight: 800;
                line-height: 1.2;
                text-align: center;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            .th-column-plot {
                display: flex;
                align-items: flex-end;
                justify-content: center;
                width: 100%;
                height: 100%;
                min-height: 0;
                padding: 2px 3px 0;
            }

            .th-column-bar {
                display: block;
                width: min(42px, 76%);
                min-width: 18px;
                border-radius: 7px 7px 2px 2px;
                box-shadow: 0 5px 12px rgba(16, 24, 40, 0.09);
                transform-origin: bottom;
                animation: th-column-grow 0.42s ease-out both;
                transition:
                    filter 0.16s ease,
                    transform 0.16s ease;
            }

            .th-column-clickable:hover .th-column-bar,
            .th-column-clickable:focus-visible .th-column-bar {
                filter: brightness(0.96);
                transform: scaleX(1.06);
            }

            .th-column-bar-blue {
                background: linear-gradient(180deg, #528bff, var(--th-brand));
            }

            .th-column-bar-green {
                background: linear-gradient(180deg, #32d583, var(--th-success));
            }

            .th-column-bar-orange {
                background: linear-gradient(180deg, #fdb022, #f79009);
            }

            .th-column-bar-red {
                background: linear-gradient(180deg, #f97066, var(--th-danger));
            }

            .th-column-bar-purple {
                background: linear-gradient(180deg, #9b8afb, var(--th-purple));
            }

            .th-column-label {
                display: -webkit-box;
                min-width: 0;
                height: 28px;
                margin-top: 4px;
                overflow: hidden;
                color: var(--th-text-soft);
                font-size: 7.8px;
                font-weight: 650;
                line-height: 1.25;
                text-align: center;
                overflow-wrap: anywhere;
                -webkit-box-orient: vertical;
                -webkit-line-clamp: 2;
            }

            .th-column-rank {
                position: absolute;
                right: 3px;
                top: 22px;
                color: #b0b8c5;
                font-size: 6.5px;
                font-weight: 800;
                line-height: 1;
            }

            @keyframes th-column-grow {
                from {
                    transform: scaleY(0.08);
                    opacity: 0.35;
                }

                to {
                    transform: scaleY(1);
                    opacity: 1;
                }
            }

            .th-ranking-list {
                display: grid;
                align-content: start;
                gap: 5px;
                min-height: 0;
                padding-top: 6px;
                overflow: hidden;
            }

            .th-ranking-row {
                display: grid;
                grid-template-columns: 21px minmax(0, 1fr);
                align-items: center;
                gap: 7px;
                min-width: 0;
                min-height: 32px;
                padding: 3px 4px;
                border-radius: 7px;
            }

            .th-ranking-clickable {
                cursor: pointer;
            }

            .th-ranking-clickable:hover {
                background: var(--th-surface-muted);
            }

            .th-ranking-index {
                color: #98a2b3;
                font-size: 7.5px;
                font-weight: 780;
                text-align: center;
            }

            .th-ranking-content {
                min-width: 0;
            }

            .th-ranking-line {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 7px;
                min-width: 0;
            }

            .th-ranking-label {
                overflow: hidden;
                color: var(--th-text-soft);
                font-size: 8.5px;
                font-weight: 640;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            .th-ranking-line strong {
                flex: 0 0 auto;
                color: var(--th-text);
                font-size: 8.5px;
                font-weight: 760;
            }

            .th-ranking-track {
                height: 4px;
                margin-top: 4px;
                overflow: hidden;
                background: #eef1f5;
                border-radius: 999px;
            }

            .th-ranking-bar {
                height: 100%;
                border-radius: inherit;
            }

            .th-bar-blue { background: var(--th-brand); }
            .th-bar-green { background: var(--th-success); }
            .th-bar-orange { background: #f79009; }
            .th-bar-red { background: var(--th-danger); }
            .th-bar-purple { background: var(--th-purple); }

            .th-empty-state {
                display: grid;
                place-items: center;
                align-content: center;
                gap: 7px;
                min-height: 0;
                color: var(--th-muted);
                font-size: 8.5px;
                text-align: center;
            }

            .th-empty-state svg {
                font-size: 22px;
                color: #b8c0cc;
            }

            .th-state-card {
                display: grid;
                place-items: center;
                align-content: center;
                gap: 8px;
                min-height: calc(100vh - 80px);
                color: var(--th-text-soft, #475467);
                background: #f4f6f9;
                text-align: center;
            }

            .th-state-card strong {
                font-size: 14px;
            }

            .th-state-card span {
                color: #7a8699;
                font-size: 10px;
            }

            .th-state-error {
                color: #b42318;
            }

            .th-retry-button {
                min-height: 32px;
                margin-top: 4px;
                padding: 6px 12px;
                color: #ffffff;
                background: #155eef;
                border: 0;
                border-radius: 8px;
                cursor: pointer;
            }

            .th-spinner {
                width: 30px;
                height: 30px;
                border: 3px solid #dfe4ea;
                border-top-color: #155eef;
                border-radius: 50%;
                animation: th-spin 0.8s linear infinite;
            }

            @keyframes th-spin {
                to { transform: rotate(360deg); }
            }

            @media (max-width: 1280px) {
                .th-topbar {
                    grid-template-columns: minmax(210px, 1fr) auto;
                }

                .th-topbar-summary {
                    display: none;
                }

                .th-nav-button {
                    padding-inline: 7px;
                }

                .th-kpi-grid-mp {
                    gap: 6px;
                }

                .th-metric-card {
                    padding: 9px;
                }

                .th-metric-helper {
                    display: none;
                }
            }

            @media (max-width: 1100px) {
                .th-dashboard {
                    height: auto;
                    min-height: calc(100vh - 58px);
                    overflow: visible;
                }

                .th-topbar {
                    grid-template-columns: 1fr;
                }

                .th-quick-nav {
                    overflow-x: auto;
                    justify-content: flex-start;
                }

                .th-workspace {
                    grid-template-columns: 1fr;
                    height: auto;
                }

                .th-zone {
                    overflow: visible;
                }

                .th-zone-primary,
                .th-zone-secondary {
                    display: grid;
                    grid-template-rows: auto;
                }

                .th-secondary-panels {
                    grid-template-columns: 1fr 1fr;
                    grid-template-rows: auto;
                }

                .th-panel {
                    min-height: 260px;
                }
            }

            @media (max-width: 760px) {
                .th-brand-subtitle {
                    display: none;
                }

                .th-nav-button span {
                    display: none;
                }

                .th-nav-button {
                    min-width: 34px;
                    padding: 7px;
                }

                .th-kpi-grid-mp {
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                }

                .th-kpi-grid-development,
                .th-status-strip,
                .th-analysis-grid,
                .th-secondary-panels {
                    grid-template-columns: 1fr;
                }

                .th-section-header {
                    flex-direction: column;
                }
            }

            @media (max-height: 720px) and (min-width: 1101px) {
                .th-dashboard {
                    height: calc(100vh - 48px);
                    min-height: calc(100vh - 48px);
                }

                .th-topbar {
                    min-height: 56px;
                    padding-block: 7px;
                }

                .th-workspace {
                    height: calc(100% - 56px);
                    padding: 9px;
                    gap: 9px;
                }

                .th-zone {
                    padding: 11px;
                    gap: 8px;
                }

                .th-section-copy p,
                .th-metric-helper {
                    display: none;
                }

                .th-metric-card {
                    min-height: 88px;
                    padding: 8px;
                }

                .th-metric-icon {
                    width: 22px;
                    height: 22px;
                    font-size: 12px;
                }

                .th-metric-value {
                    margin-top: 5px;
                    font-size: 21px;
                }

                .th-status-item {
                    min-height: 41px;
                    padding-block: 5px;
                }

                .th-ranking-row {
                    min-height: 27px;
                }
            }
        </style>
    `;
}