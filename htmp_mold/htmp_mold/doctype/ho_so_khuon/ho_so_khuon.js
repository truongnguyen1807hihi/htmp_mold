// Copyright (c) 2026, tuonglm and contributors
// For license information, please see license.txt


const HSK_API_METHOD =
    "htmp_mold.htmp_mold.doctype.ho_so_khuon.ho_so_khuon.get_overview_data";


frappe.ui.form.on("Ho So Khuon", {
    refresh(frm) {
        load_ho_so_khuon_overview(frm);
    },

    after_save(frm) {
        load_ho_so_khuon_overview(frm);
    },
});


async function load_ho_so_khuon_overview(frm) {
    const htmlField =
        frm.fields_dict.overview_html;

    if (!htmlField) {
        console.error(
            "Không tìm thấy field overview_html"
        );

        return;
    }

    const $wrapper =
        htmlField.$wrapper ||
        $(htmlField.wrapper);

    if (frm.is_new()) {
        $wrapper.html(`
            <div class="hsk-empty-message">
                <div class="hsk-empty-icon">
                    📁
                </div>

                <strong>
                    Hồ sơ khuôn chưa được lưu
                </strong>

                <div>
                    Vui lòng lưu Hồ Sơ Khuôn trước khi sử dụng
                    bảng điều khiển.
                </div>
            </div>
        `);

        return;
    }

    $wrapper.html(`
        <div class="hsk-loading">
            Đang tải dữ liệu Hồ Sơ Khuôn...
        </div>
    `);

    try {
        const response = await frappe.call({
            method: HSK_API_METHOD,

            args: {
                name: frm.doc.name,
            },

            freeze: false,
        });

        const data = response.message;

        if (!data) {
            throw new Error(
                "Backend không trả về dữ liệu."
            );
        }

        render_ho_so_khuon_overview(
            frm,
            $wrapper,
            data
        );

    } catch (error) {
        console.error(
            "Lỗi tải overview Hồ Sơ Khuôn:",
            error
        );

        $wrapper.html(`
            <div class="hsk-error-message">
                <strong>
                    Không thể tải bảng điều khiển
                </strong>

                <div>
                    ${escape_html(
            get_server_error_message(error)
        )}
                </div>
            </div>
        `);
    }
}


function render_ho_so_khuon_overview(
    frm,
    $wrapper,
    data
) {
    const shot =
        data.shot || {};

    const trial =
        data.trial || {};

    const repair =
        data.repair || {};

    const maintenance =
        data.maintenance || {};

    const latestTrial =
        trial.latest || null;

    const latestRepair =
        repair.latest || null;

    const latestMaintenance =
        maintenance.latest || null;

    const moldHealth =
        get_mold_health_summary(
            {
                ...(data.mold || {}),

                // Fallback trực tiếp từ Form để giao diện vẫn đúng
                // khi worker/backend chưa reload phiên bản API mới.
                tinh_trang_khuon:
                    data.mold?.tinh_trang_khuon ||
                    frm.doc.tinh_trang_khuon ||
                    "",
            },
            repair,
            shot
        );

    const shotStyle =
        get_shot_style(
            shot.status_key
        );

    const progressWidth = Math.min(
        Math.max(
            Number(shot.bar_percent || 0),
            0
        ),
        100
    );

    const html = `
        <style>
            .hsk-dashboard {
                padding: 16px;
                margin: 2px 0 18px;

                background: var(--card-bg, #ffffff);
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 16px;

                box-shadow:
                    0 5px 18px rgba(15, 23, 42, 0.06);
            }

            /* ==========================
               TRẠNG THÁI NHỎ Ở GÓC
               ========================== */

            .hsk-dashboard-toolbar {
                display: flex;
                align-items: center;
                justify-content: flex-end;
                min-height: 28px;
                margin-bottom: 10px;
            }

            .hsk-health-chip {
                display: inline-flex;
                align-items: center;
                gap: 7px;
                max-width: 100%;
                padding: 6px 10px;

                background: var(--health-background);
                color: var(--health-color);
                border: 1px solid var(--health-border);
                border-radius: 999px;

                font-size: 10px;
                font-weight: 800;
                line-height: 1.2;
                white-space: nowrap;
            }

            .hsk-health-chip-icon {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                width: 18px;
                height: 18px;

                background: var(--health-icon-background);
                border-radius: 50%;
                font-size: 10px;
                font-weight: 900;
            }

            /* ==========================
               THỐNG KÊ SHOT
               ========================== */

            .hsk-shot-grid {
                display: grid;
                grid-template-columns:
                    repeat(4, minmax(0, 1fr));
                gap: 11px;

                margin-bottom: 16px;
            }

            .hsk-shot-card {
                display: grid;
                grid-template-columns:
                    44px minmax(0, 1fr);
                align-items: center;
                gap: 11px;

                min-width: 0;
                min-height: 94px;
                padding: 12px 13px;

                background: var(--subtle-fg, #f8fafc);
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 12px;
            }

            .hsk-shot-icon {
                display: flex;
                align-items: center;
                justify-content: center;

                width: 44px;
                height: 44px;

                background: var(--icon-bg);
                color: var(--icon-color);

                border-radius: 11px;

                font-size: 21px;
                font-weight: 800;
            }

            .hsk-shot-content {
                min-width: 0;
            }

            .hsk-shot-label {
                margin-bottom: 4px;

                color: var(--text-muted, #64748b);
                font-size: 9px;
                font-weight: 750;
                line-height: 1.3;
                text-transform: uppercase;
            }

            .hsk-shot-value {
                color: var(--heading-color, #111827);
                font-size: 22px;
                font-weight: 850;
                line-height: 1.1;

                overflow-wrap: anywhere;
            }

            .hsk-shot-unit {
                margin-top: 2px;

                color: var(--text-muted, #64748b);
                font-size: 10px;
                font-weight: 600;
            }

            .hsk-progress-header {
                display: grid;
                grid-template-columns: 1fr auto;
                align-items: center;
                gap: 15px;

                margin-bottom: 7px;

                color: ${shotStyle.color};
                font-size: 11px;
                font-weight: 750;
            }

            .hsk-progress-header > span:last-child {
                text-align: right;
            }

            .hsk-progress {
                width: 100%;
                height: 9px;

                margin-bottom: 19px;
                overflow: hidden;

                background: #e5e7eb;
                border-radius: 999px;
            }

            .hsk-progress-bar {
                width: ${progressWidth}%;

                height: 100%;

                background: ${shotStyle.color};
                border-radius: inherit;

                transition: width 0.6s ease;
            }

            /* ==========================
               BA CARD NGHIỆP VỤ
               ========================== */

            .hsk-business-grid {
                display: grid;
                grid-template-columns:
                    repeat(3, minmax(0, 1fr));
                align-items: stretch;
                gap: 13px;
            }

            .hsk-business-card {
            display: flex;
            flex-direction: column;

            min-width: 0;
            min-height: 240px;
            padding: 14px;

            background: var(--card-bg, #ffffff);
            border: 1px solid var(--border-color, #e5e7eb);
            border-top: 4px solid var(--accent);
            border-radius: 13px;

            box-shadow:
                0 3px 10px rgba(15, 23, 42, 0.055);

            transition:
                transform 0.18s ease,
                box-shadow 0.18s ease,
                border-color 0.18s ease;
        }

            .hsk-business-card:hover {
                transform: translateY(-2px);

                border-color: var(--accent);

                box-shadow:
                    0 10px 24px rgba(15, 23, 42, 0.1);
            }

            .hsk-business-header {
                display: grid;
                grid-template-columns:
                    44px minmax(0, 1fr) auto;
                align-items: center;
                gap: 11px;

                min-width: 0;
                padding-bottom: 12px;

                border-bottom:
                    1px solid var(--border-color, #e5e7eb);
            }

            .hsk-business-icon {
                display: flex;
                align-items: center;
                justify-content: center;

                width: 44px;
                height: 44px;

                background: var(--soft);
                color: var(--accent);

                border-radius: 11px;

                font-size: 21px;
            }

            .hsk-business-heading {
                min-width: 0;
            }

            .hsk-business-title {
                color: var(--heading-color, #111827);
                font-size: 15px;
                font-weight: 800;
                line-height: 1.3;

                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            .hsk-business-count {
                display: flex;
                flex-direction: column;
                align-items: flex-end;
                justify-content: center;

                min-width: 58px;

                color: var(--accent);
                text-align: right;
            }

            .hsk-business-count-number {
                font-size: 29px;
                font-weight: 850;
                line-height: 0.95;
            }

            .hsk-business-count-label {
                margin-top: 4px;

                font-size: 9px;
                font-weight: 750;
                line-height: 1;
            }

            .hsk-summary-list {
                display: flex;
                flex: 1;
                flex-direction: column;
            }

            .hsk-summary-row {
                display: grid;
                grid-template-columns:
                    minmax(106px, 46%)
                    minmax(0, 54%);
                align-items: center;
                gap: 9px;

                min-height: 40px;
                padding: 7px 1px;

                border-bottom:
                    1px dashed var(--border-color, #e5e7eb);
            }

            .hsk-summary-row:last-child {
                border-bottom: none;
            }

            .hsk-summary-label {
                min-width: 0;

                color: var(--text-muted, #64748b);
                font-size: 10px;
                line-height: 1.35;
            }

            .hsk-summary-value {
                min-width: 0;

                color: var(--text-color, #1f2937);
                font-size: 11px;
                font-weight: 750;
                line-height: 1.35;
                text-align: right;

                overflow-wrap: anywhere;
            }

            .hsk-status-badge {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                justify-self: end;

                max-width: 100%;
                padding: 4px 9px;

                border-radius: 999px;

                font-size: 10px;
                font-weight: 750;
                line-height: 1.2;
                text-align: center;
            }

            .hsk-business-footer {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 8px;

                margin-top: 11px;
                padding-top: 11px;

                border-top:
                    1px solid var(--border-color, #e5e7eb);
            }

            .hsk-action-button {
                display: inline-flex;
                align-items: center;
                justify-content: center;

                width: 100%;
                min-width: 0;
                min-height: 37px;
                padding: 7px 8px;

                border-radius: 8px;

                font-size: 11px;
                font-weight: 750;
                line-height: 1.2;
                text-align: center;

                cursor: pointer;

                transition:
                    opacity 0.15s ease,
                    background 0.15s ease;
            }

            .hsk-action-primary {
                background: var(--accent);
                color: #ffffff;
                border: 1px solid var(--accent);
            }

            .hsk-action-primary:hover {
                color: #ffffff;
                opacity: 0.92;
            }

            .hsk-action-secondary {
                background: transparent;
                color: var(--accent);
                border: 1px solid var(--accent);
            }

            .hsk-action-secondary:hover {
                background: var(--soft);
                color: var(--accent);
            }

            .hsk-action-button:disabled {
                opacity: 0.4;
                cursor: not-allowed;
            }

            .hsk-card-warning {
                padding: 7px 8px;
                margin: 9px 0 0;

                background: #fff7ed;
                color: #9a3412;
                border: 1px solid #fed7aa;
                border-radius: 7px;

                font-size: 10px;
                line-height: 1.4;
            }

            /* ==========================
               TIẾN TRÌNH T0 → SAT
               ========================== */

            .hsk-trial-history {
                margin-top: 13px;
                padding: 13px 15px;

                background: var(--card-bg, #ffffff);
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 12px;

                box-shadow:
                    0 2px 8px rgba(15, 23, 42, 0.045);
            }

            .hsk-trial-history-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 13px;

                margin-bottom: 11px;
            }

            .hsk-trial-history-title {
                color: var(--heading-color, #111827);
                font-size: 13px;
                font-weight: 800;
            }

            .hsk-trial-history-subtitle {
                margin-top: 2px;

                color: var(--text-muted, #64748b);
                font-size: 9px;
            }

            .hsk-trial-view-all {
                flex: 0 0 auto;

                min-height: 31px;
                padding: 5px 11px;

                background: transparent;
                color: #4f46e5;

                border: 1px solid #4f46e5;
                border-radius: 7px;

                font-size: 10px;
                font-weight: 700;

                cursor: pointer;
            }

            .hsk-trial-view-all:hover {
                background: #eef2ff;
            }

            .hsk-trial-view-all:disabled {
                opacity: 0.4;
                cursor: not-allowed;
            }

            .hsk-trial-stage-grid {
                display: grid;
                grid-template-columns:
                    repeat(7, minmax(70px, 1fr));
                gap: 8px;
            }

            .hsk-trial-stage {
                display: grid;
                grid-template-columns:
                    29px minmax(0, 1fr);
                align-items: center;
                gap: 7px;

                min-width: 0;
                min-height: 46px;
                padding: 7px 8px;

                background: var(--subtle-fg, #f8fafc);
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 9px;
            }

            .hsk-trial-stage-clickable {
                cursor: pointer;

                transition:
                    transform 0.15s ease,
                    border-color 0.15s ease,
                    box-shadow 0.15s ease;
            }

            .hsk-trial-stage-clickable:hover {
                transform: translateY(-1px);

                border-color: var(--stage-color);

                box-shadow:
                    0 4px 10px rgba(15, 23, 42, 0.08);
            }

            .hsk-trial-stage-circle {
                display: flex;
                align-items: center;
                justify-content: center;

                width: 29px;
                height: 29px;

                background: var(--stage-color);
                color: #ffffff;

                border-radius: 50%;

                font-size: 12px;
                font-weight: 800;
            }

            .hsk-trial-stage-content {
                min-width: 0;
            }

            .hsk-trial-stage-name {
                color: var(--heading-color, #111827);
                font-size: 10px;
                font-weight: 800;
            }

            .hsk-trial-stage-status {
                margin-top: 1px;

                overflow: hidden;

                color: var(--text-muted, #64748b);
                font-size: 8px;
                line-height: 1.25;

                text-overflow: ellipsis;
                white-space: nowrap;
            }

            .hsk-loading,
            .hsk-empty-message,
            .hsk-error-message {
                padding: 22px;

                border: 1px dashed var(--border-color, #d1d5db);
                border-radius: 12px;

                color: var(--text-muted, #64748b);
                text-align: center;
            }

            .hsk-empty-message {
                display: grid;
                gap: 6px;
            }

            .hsk-empty-icon {
                font-size: 28px;
            }

            .hsk-error-message {
                display: grid;
                gap: 6px;

                background: #fef2f2;
                color: #b91c1c;
                border-color: #ef4444;
            }

            @media (max-width: 1180px) {
                .hsk-shot-grid {
                    grid-template-columns:
                        repeat(2, minmax(0, 1fr));
                }

                .hsk-business-grid {
                    grid-template-columns:
                        repeat(2, minmax(0, 1fr));
                }

                .hsk-business-card:last-child {
                    grid-column: 1 / -1;
                }

                .hsk-trial-stage-grid {
                    grid-template-columns:
                        repeat(4, minmax(70px, 1fr));
                }
            }

            @media (max-width: 760px) {
                .hsk-dashboard {
                    padding: 13px;
                }

                .hsk-shot-grid,
                .hsk-business-grid {
                    grid-template-columns: 1fr;
                }

                .hsk-business-card:last-child {
                    grid-column: auto;
                }

                .hsk-progress-header {
                    grid-template-columns: 1fr;
                    gap: 4px;
                }

                .hsk-progress-header > span:last-child {
                    text-align: left;
                }

                .hsk-trial-history-header {
                    align-items: flex-start;
                }

                .hsk-trial-stage-grid {
                    grid-template-columns:
                        repeat(2, minmax(0, 1fr));
                }
            }

            @media (max-width: 420px) {
                .hsk-business-footer {
                    grid-template-columns: 1fr;
                }

                .hsk-summary-row {
                    grid-template-columns:
                        minmax(94px, 44%)
                        minmax(0, 56%);
                }

                .hsk-trial-history-header {
                    flex-direction: column;
                }

                .hsk-trial-view-all {
                    width: 100%;
                }

                .hsk-trial-stage-grid {
                    grid-template-columns: 1fr;
                }
            }
        </style>

        <div class="hsk-dashboard">

            <div class="hsk-dashboard-toolbar">
                ${render_mold_health_chip(moldHealth)}
            </div>

            <div class="hsk-shot-grid">
                ${render_shot_card({
        label: "Tổng shot lũy kế",
        value: shot.total,
        icon: "▥",
        iconColor: "#7c3aed",
        iconBackground: "#f3e8ff",
    })}

                ${render_shot_card({
        label: "Shot sau bảo dưỡng",
        value: shot.current,
        icon: "🔧",
        iconColor: "#2563eb",
        iconBackground: "#eff6ff",
    })}

                ${render_shot_card({
        label: "Ngưỡng bảo trì",
        value: shot.max,
        icon: "◇",
        iconColor: "#f97316",
        iconBackground: "#fff7ed",
    })}

                ${render_shot_card({
        label:
            shot.overdue_shots > 0
                ? "Shot quá hạn"
                : "Shot còn lại",

        value:
            shot.overdue_shots > 0
                ? shot.overdue_shots
                : shot.remaining,

        icon:
            shot.overdue_shots > 0
                ? "!"
                : "◎",

        iconColor:
            shot.overdue_shots > 0
                ? "#dc2626"
                : "#059669",

        iconBackground:
            shot.overdue_shots > 0
                ? "#fef2f2"
                : "#ecfdf5",
    })}
            </div>

            <div class="hsk-progress-header">
                <span>
                    Tiến độ chu kỳ:
                    ${format_percent(
        shot.percent
    )}
                </span>

                <span>
                    ${escape_html(
        shot.status_text ||
        "Chưa xác định"
    )}
                </span>
            </div>

            <div class="hsk-progress">
                <div class="hsk-progress-bar"></div>
            </div>

            <div class="hsk-business-grid">
                ${render_trial_card(
        trial,
        latestTrial
    )}

                ${render_repair_card(
        repair,
        latestRepair
    )}

                ${render_maintenance_card(
        maintenance,
        latestMaintenance
    )}
            </div>

            <div class="hsk-trial-history">
                <div class="hsk-trial-history-header">
                    <div>
                        <div class="hsk-trial-history-title">
                            Tiến trình thử khuôn
                        </div>

                        <div class="hsk-trial-history-subtitle">
                            Nhấn vào lần thử để mở phiếu tương ứng
                        </div>
                    </div>

                    <button
                        type="button"
                        class="hsk-trial-view-all"
                        data-view-doctype="Nhat Ky Thu Khuon"
                        ${!trial.exists ||
            !trial.can_read
            ? "disabled"
            : ""
        }
                    >
                        Xem tất cả
                    </button>
                </div>

                <div class="hsk-trial-stage-grid">
                    ${render_trial_stages_compact(
            trial.stages || {}
        )}
                </div>
            </div>

        </div>
    `;

    $wrapper.html(html);

    bind_overview_events(
        frm,
        $wrapper
    );
}


function render_mold_health_chip(health) {
    return `
        <div
            class="hsk-health-chip"
            title="${escape_html(health.detail || health.title)}"
            style="
                --health-color: ${health.color};
                --health-background: ${health.background};
                --health-border: ${health.border};
                --health-icon-background: ${health.iconBackground};
            "
        >
            <span class="hsk-health-chip-icon">
                ${escape_html(health.icon)}
            </span>

            <span>${escape_html(health.title)}</span>
        </div>
    `;
}


function render_shot_card({
    label,
    value,
    icon,
    iconColor,
    iconBackground,
}) {
    return `
        <div
            class="hsk-shot-card"
            style="
                --icon-color: ${iconColor};
                --icon-bg: ${iconBackground};
            "
        >
            <div class="hsk-shot-icon">
                ${escape_html(icon)}
            </div>

            <div class="hsk-shot-content">
                <div class="hsk-shot-label">
                    ${escape_html(label)}
                </div>

                <div class="hsk-shot-value">
                    ${format_integer(value)}
                </div>

                <div class="hsk-shot-unit">
                    shot
                </div>
            </div>
        </div>
    `;
}

function render_business_header({
    icon,
    title,
    count,
}) {
    return `
        <div class="hsk-business-header">
            <div class="hsk-business-icon">
                ${escape_html(icon)}
            </div>

            <div class="hsk-business-heading">
                <div class="hsk-business-title">
                    ${escape_html(title)}
                </div>
            </div>

            <div class="hsk-business-count">
                <div class="hsk-business-count-number">
                    ${format_integer(count)}
                </div>

                <div class="hsk-business-count-label">
                    phiếu
                </div>
            </div>
        </div>
    `;
}

function render_trial_card(
    trial,
    latest
) {
    const status =
        latest?.trang_thai_ket_qua ||
        "Chưa có";

    const statusStyle =
        get_trial_status_style(status);

  return `
    <div
        class="hsk-business-card"
        style="
            --accent: #4f46e5;
            --soft: #eef2ff;
        "
    >
        ${render_business_header({
            icon: "🧪",
            title: "Thử khuôn",
            count: trial.count,
        })}

        ${render_card_warning(
            trial,
            "Nhật Ký Thử Khuôn"
        )}

        <div class="hsk-summary-list">
            ${render_summary_row(
                "Lần thử gần nhất",
                latest?.loai_thu_khuon ||
                "Chưa có"
            )}

            ${render_summary_row(
                "Ngày thử",
                format_date(
                    latest?.ngay_thu
                )
            )}

            ${render_status_row(
                "Kết quả",
                status,
                statusStyle
            )}
        </div>

        ${render_card_footer({
            doctype: "Nhat Ky Thu Khuon",
            createLabel: "+ Tạo phiếu",
            canCreate: trial.can_create,
            canRead: trial.can_read,
            exists: trial.exists,
        })}
    </div>
`;
}


function render_repair_card(
    repair,
    latest
) {
    const status =
        latest?.trang_thai ||
        "Chưa có";

    const statusStyle =
        get_repair_status_style(status);

    return `
        <div
            class="hsk-business-card"
            style="
                --accent: #ef4444;
                --soft: #fef2f2;
            "
        >
            ${render_business_header({
                icon: "⚠",
                title: "Yêu cầu sửa khuôn",
                count: repair.count,
            })}

            ${render_card_warning(
                repair,
                "Yêu Cầu Sửa Khuôn"
            )}

            <div class="hsk-summary-list">
                ${render_summary_row(
                    "Phiếu đang pending",
                    format_integer(
                        get_pending_repair_count(repair)
                    )
                )}

                ${render_summary_row(
                    "Lỗi nhiều nhất",
                    get_top_repair_error(repair).label
                )}

                ${render_summary_row(
                    "Số lần phát sinh",
                    format_integer(
                        get_top_repair_error(repair).total
                    )
                )}

                ${render_status_row(
                    "Trạng thái gần nhất",
                    status,
                    statusStyle
                )}
            </div>

            ${render_card_footer({
                doctype: "Yeu Cau Sua Khuon",
                createLabel: "+ Tạo yêu cầu",
                canCreate: repair.can_create,
                canRead: repair.can_read,
                exists: repair.exists,
            })}
        </div>
    `;
}


function render_maintenance_card(
    maintenance,
    latest
) {
    return `
        <div
            class="hsk-business-card"
            style="
                --accent: #f59e0b;
                --soft: #fffbeb;
            "
        >
            ${render_business_header({
                icon: "🔧",
                title: "Bảo dưỡng khuôn",
                count: maintenance.count,
            })}

            ${render_card_warning(
                maintenance,
                "Phiếu Bảo Dưỡng Khuôn"
            )}

            <div class="hsk-summary-list">
                ${render_summary_row(
                    "Loại bảo dưỡng",
                    latest?.loai_bao_duong ||
                    "Chưa có"
                )}

                ${render_summary_row(
                    "Ngày thực hiện",
                    format_date(
                        latest?.ngay_thuc_hien
                    )
                )}

                ${render_summary_row(
                    "Shot lúc bảo dưỡng",
                    latest
                        ? `${format_integer(
                            latest.so_shot_thuc_hien
                        )} shot`
                        : "Chưa có"
                )}
            </div>

            ${render_card_footer({
                doctype: "Phieu Bao Duong Khuon",
                createLabel: "+ Ghi nhận",
                canCreate: maintenance.can_create,
                canRead: maintenance.can_read,
                exists: maintenance.exists,
            })}
        </div>
    `;
}


function render_summary_row(
    label,
    value
) {
    const displayValue =
        value === null ||
            value === undefined ||
            value === ""
            ? "Chưa có"
            : value;

    return `
        <div class="hsk-summary-row">
            <div class="hsk-summary-label">
                ${escape_html(label)}
            </div>

            <div class="hsk-summary-value">
                ${escape_html(displayValue)}
            </div>
        </div>
    `;
}


function render_status_row(
    label,
    value,
    style
) {
    return `
        <div class="hsk-summary-row">
            <div class="hsk-summary-label">
                ${escape_html(label)}
            </div>

            <div
                class="hsk-status-badge"
                style="
                    color: ${style.color};
                    background: ${style.background};
                "
            >
                ${escape_html(value)}
            </div>
        </div>
    `;
}


function render_card_warning(
    config,
    label
) {
    if (!config.exists) {
        return `
            <div class="hsk-card-warning">
                Không tìm thấy DocType
                ${escape_html(label)}.
            </div>
        `;
    }

    if (!config.can_read) {
        return `
            <div class="hsk-card-warning">
                Bạn không có quyền xem dữ liệu.
            </div>
        `;
    }

    if (config.error) {
        return `
            <div class="hsk-card-warning">
                ${escape_html(config.error)}
            </div>
        `;
    }

    return "";
}


function render_card_footer({
    doctype,
    createLabel,
    canCreate,
    canRead,
    exists,
}) {
    const createDisabled =
        !exists || !canCreate;

    const viewDisabled =
        !exists || !canRead;

    return `
        <div class="hsk-business-footer">
            <button
                type="button"
                class="
                    hsk-action-button
                    hsk-action-primary
                "
                data-create-doctype="${escape_html(
        doctype
    )}"
                ${createDisabled ? "disabled" : ""}
            >
                ${escape_html(createLabel)}
            </button>

            <button
                type="button"
                class="
                    hsk-action-button
                    hsk-action-secondary
                "
                data-view-doctype="${escape_html(
        doctype
    )}"
                ${viewDisabled ? "disabled" : ""}
            >
                Xem chi tiết
            </button>
        </div>
    `;
}


function render_trial_stages_compact(
    stageData
) {
    const stages = [
        "T0",
        "T1",
        "T2",
        "T3",
        "LPP",
        "FAT",
        "SAT",
    ];

    return stages
        .map((stage) => {
            const trial =
                stageData[stage] || null;

            const status =
                trial?.trang_thai_ket_qua ||
                "Chưa thử";

            const style =
                get_trial_stage_style(status);

            const encodedName =
                trial?.name
                    ? encodeURIComponent(
                        trial.name
                    )
                    : "";

            return `
                <div
                    class="
                        hsk-trial-stage
                        ${trial
                    ? "hsk-trial-stage-clickable"
                    : ""
                }
                    "
                    style="
                        --stage-color: ${style.color};
                    "
                    ${trial
                    ? `data-trial-name="${encodedName}"`
                    : ""
                }
                >
                    <div class="hsk-trial-stage-circle">
                        ${escape_html(style.icon)}
                    </div>

                    <div class="hsk-trial-stage-content">
                        <div class="hsk-trial-stage-name">
                            ${escape_html(stage)}
                        </div>

                        <div class="hsk-trial-stage-status">
                            ${escape_html(status)}
                        </div>
                    </div>
                </div>
            `;
        })
        .join("");
}


function bind_overview_events(
    frm,
    $wrapper
) {
    $wrapper
        .find(
            "[data-create-doctype]:not(:disabled)"
        )
        .off(".hsk_create")
        .on(
            "click.hsk_create",
            function () {
                const doctype =
                    $(this).attr(
                        "data-create-doctype"
                    );

                create_related_document(
                    frm,
                    doctype
                );
            }
        );

    $wrapper
        .find(
            "[data-view-doctype]:not(:disabled)"
        )
        .off(".hsk_view")
        .on(
            "click.hsk_view",
            function () {
                const doctype =
                    $(this).attr(
                        "data-view-doctype"
                    );

                open_related_list(
                    frm,
                    doctype
                );
            }
        );

    $wrapper
        .find("[data-trial-name]")
        .off(".hsk_trial_stage")
        .on(
            "click.hsk_trial_stage",
            function () {
                const encodedName =
                    $(this).attr(
                        "data-trial-name"
                    );

                if (!encodedName) {
                    return;
                }

                frappe.set_route(
                    "Form",
                    "Nhat Ky Thu Khuon",
                    decodeURIComponent(
                        encodedName
                    )
                );
            }
        );
}


function create_related_document(
    frm,
    doctype
) {
    if (frm.is_new()) {
        frappe.msgprint(
            "Vui lòng lưu Hồ Sơ Khuôn trước."
        );

        return;
    }

    frappe.route_options = {
        ma_khuon: frm.doc.name,
    };

    frappe.new_doc(doctype);
}


function open_related_list(
    frm,
    doctype
) {
    if (frm.is_new()) {
        frappe.msgprint(
            "Vui lòng lưu Hồ Sơ Khuôn trước."
        );

        return;
    }

    frappe.route_options = {
        ma_khuon: frm.doc.name,
    };

    frappe.set_route(
        "List",
        doctype
    );
}


function get_pending_repair_count(repair) {
    const value =
        repair?.pending_count ??
        repair?.open_count ??
        0;

    return Math.max(
        Number(value || 0),
        0
    );
}


function get_top_repair_error(repair) {
    const source =
        repair?.top_error ||
        repair?.most_frequent_error ||
        {};

    const label =
        source.label ||
        source.loai_loi ||
        source.name ||
        "Chưa có";

    const total =
        Number(
            source.total ??
            source.count ??
            source.so_lan ??
            0
        );

    return {
        label,
        total: Math.max(total, 0),
    };
}


function get_mold_health_summary(
    mold,
    repair,
    shot
) {
    const pendingCount =
        get_pending_repair_count(repair);

    const operatingStatusRaw =
        String(mold?.trang_thai || "").trim();

    const conditionRaw =
        String(mold?.tinh_trang_khuon || "").trim();

    const operatingStatus =
        normalize_text(operatingStatusRaw);

    const condition =
        normalize_text(conditionRaw);

    const isStopped =
        operatingStatus.includes("huy") ||
        operatingStatus.includes("ngung") ||
        operatingStatus.includes("khong su dung");

    const isRepairing =
        pendingCount > 0 ||
        operatingStatus.includes("dang sua");

    // Các mã dữ liệu cũ như NG, NG1CP, NG10, NG1HL...
    // đều được nhận là tình trạng khuôn NG.
    const isConditionNg =
        condition === "ng" ||
        condition.startsWith("ng") ||
        condition.includes("loi");

    const isWaitingMaintenance =
        operatingStatus.includes("cho bao duong");

    if (isStopped) {
        return {
            title: "Ngừng hoạt động",
            detail:
                operatingStatusRaw ||
                "Khuôn hiện không được sử dụng.",
            icon: "■",
            color: "#475569",
            background: "#f8fafc",
            border: "#cbd5e1",
            iconBackground: "#e2e8f0",
        };
    }

    if (isRepairing) {
        return {
            title: "Khuôn NG / đang sửa",
            detail:
                pendingCount > 0
                    ? `Có ${format_integer(
                        pendingCount
                    )} phiếu sửa chưa hoàn thành${
                        conditionRaw
                            ? `. Tình trạng: ${conditionRaw}`
                            : "."
                    }`
                    : `Trạng thái: ${
                        operatingStatusRaw || "Đang sửa"
                    }${
                        conditionRaw
                            ? `. Tình trạng: ${conditionRaw}`
                            : "."
                    }`,
            icon: "!",
            color: "#dc2626",
            background: "#fff7f7",
            border: "#fecaca",
            iconBackground: "#fee2e2",
        };
    }

    if (isConditionNg) {
        return {
            title: "Khuôn NG",
            detail:
                conditionRaw
                    ? `Tình trạng khuôn: ${conditionRaw}.`
                    : "Khuôn đang có tình trạng NG.",
            icon: "!",
            color: "#dc2626",
            background: "#fff7f7",
            border: "#fecaca",
            iconBackground: "#fee2e2",
        };
    }

    if (
        isWaitingMaintenance ||
        shot?.status_key === "overdue"
    ) {
        return {
            title: "Cần bảo dưỡng",
            detail:
                operatingStatusRaw ||
                shot?.status_text ||
                "Khuôn đã đến hạn bảo dưỡng.",
            icon: "!",
            color: "#c2410c",
            background: "#fff7ed",
            border: "#fed7aa",
            iconBackground: "#ffedd5",
        };
    }

    if (shot?.status_key === "warning") {
        return {
            title: "Đang hoạt động – cần chú ý",
            detail:
                shot?.status_text ||
                "Khuôn sắp đến hạn bảo dưỡng.",
            icon: "△",
            color: "#b45309",
            background: "#fffbeb",
            border: "#fde68a",
            iconBackground: "#fef3c7",
        };
    }

    return {
        title: "Đang hoạt động",
        detail:
            conditionRaw
                ? `Tình trạng khuôn: ${conditionRaw}.`
                : "Không có phiếu sửa pending và chưa ghi nhận bất thường đang mở.",
        icon: "✓",
        color: "#15803d",
        background: "#f0fdf4",
        border: "#bbf7d0",
        iconBackground: "#dcfce7",
    };
}

function get_shot_style(statusKey) {
    const styles = {
        safe: {
            color: "#16a34a",
        },

        warning: {
            color: "#f59e0b",
        },

        overdue: {
            color: "#ef4444",
        },
    };

    return (
        styles[statusKey] ||
        styles.safe
    );
}


function get_trial_status_style(status) {
    const value =
        normalize_text(status);

    if (value === "ok") {
        return {
            color: "#15803d",
            background: "#dcfce7",
        };
    }

    if (value === "ng") {
        return {
            color: "#b91c1c",
            background: "#fee2e2",
        };
    }

    if (value === "conditional ok") {
        return {
            color: "#a16207",
            background: "#fef3c7",
        };
    }

    return {
        color: "#64748b",
        background: "#f1f5f9",
    };
}


function get_trial_stage_style(status) {
    const value =
        normalize_text(status);

    if (value === "ok") {
        return {
            color: "#16a34a",
            icon: "✓",
        };
    }

    if (value === "ng") {
        return {
            color: "#ef4444",
            icon: "✕",
        };
    }

    if (value === "conditional ok") {
        return {
            color: "#f59e0b",
            icon: "!",
        };
    }

    return {
        color: "#cbd5e1",
        icon: "○",
    };
}


function get_repair_status_style(status) {
    const value =
        normalize_text(status);

    if (value === "hoan thanh") {
        return {
            color: "#15803d",
            background: "#dcfce7",
        };
    }

    if (value === "dang sua") {
        return {
            color: "#1d4ed8",
            background: "#dbeafe",
        };
    }

    if (value === "cho xu ly") {
        return {
            color: "#b45309",
            background: "#fef3c7",
        };
    }

    return {
        color: "#64748b",
        background: "#f1f5f9",
    };
}


function normalize_text(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(
            /[\u0300-\u036f]/g,
            ""
        )
        .replace(/đ/g, "d")
        .replace(/Đ/g, "D")
        .trim()
        .toLowerCase();
}


function format_integer(value) {
    const numberValue =
        Number(value || 0);

    return new Intl.NumberFormat(
        "vi-VN",
        {
            maximumFractionDigits: 0,
        }
    ).format(numberValue);
}


function format_percent(value) {
    return `${Number(value || 0).toFixed(1)
        }%`;
}


function format_date(value) {
    if (!value) {
        return "Chưa có";
    }

    try {
        return frappe.datetime.str_to_user(
            value
        );
    } catch (error) {
        return String(value);
    }
}


function get_server_error_message(error) {
    const response =
        error?.responseJSON || {};

    if (response._server_messages) {
        try {
            const messages = JSON.parse(
                response._server_messages
            );

            return messages
                .map((item) => {
                    try {
                        const parsed =
                            JSON.parse(item);

                        return (
                            parsed.message ||
                            item
                        );

                    } catch {
                        return item;
                    }
                })
                .join("\n");

        } catch {
            return response._server_messages;
        }
    }

    if (response.exception) {
        return response.exception;
    }

    if (response.exc) {
        return response.exc;
    }

    if (error?.message) {
        return error.message;
    }

    return "Không xác định được lỗi server.";
}


function escape_html(value) {
    return $("<div>")
        .text(
            value === null ||
                value === undefined
                ? ""
                : String(value)
        )
        .html();
}

/* ============================================================
 * PHẦN XEM HỒ SƠ DẠNG EXCEL + IMPORT EXCEL GỐC
 * Đã ghép vào file đầy đủ; không cần dán thêm file khác.
 * ============================================================ */

frappe.ui.form.on("Ho So Khuon", {
    refresh(frm) {
        hsk_excel_add_buttons(frm);
    },
});

function hsk_excel_add_buttons(frm) {
    if (frm.is_new()) {
        return;
    }

    frm.add_custom_button(__("Xem hồ sơ dạng Excel"), () => {
        hsk_excel_open_view(frm);
    }, __("Dữ liệu"));

    const canWrite = Boolean(
        frm.perm &&
        frm.perm[0] &&
        frm.perm[0].write
    );

    if (!canWrite) {
        return;
    }

    frm.add_custom_button(__("Import Excel gốc"), () => {
        const uploader = new frappe.ui.FileUploader({
            doctype: frm.doctype,
            docname: frm.docname,
            folder: "Home/Attachments",
            restrictions: {
                allowed_file_types: [".xlsx"],
                max_file_size: 50 * 1024 * 1024,
            },
            on_success(fileDoc) {
                hsk_excel_preview(frm, fileDoc.file_url);
            },
        });

        uploader.dialog.set_title(
            __("Chọn file Hồ sơ khuôn đang sử dụng")
        );
    }, __("Dữ liệu"));
}

function hsk_excel_preview(frm, fileUrl) {
    frappe.call({
        method: [
            "htmp_mold.htmp_mold.doctype.ho_so_khuon",
            "excel_source_import.preview_excel_source",
        ].join("."),
        args: {
            file_url: fileUrl,
            current_mold: frm.doc.name,
        },
        freeze: true,
        freeze_message: __("Đang đọc dữ liệu Excel..."),
        callback(response) {
            const result = response.message || {};
            const errors = result.errors || [];
            const warnings = result.warnings || [];

            if (errors.length) {
                frappe.msgprint({
                    title: __("Không thể import"),
                    indicator: "red",
                    message: errors
                        .map(hsk_excel_escape)
                        .join("<br>"),
                });
                return;
            }

            const warningHtml = warnings.length
                ? `
                    <div class="alert alert-warning" style="margin-top:12px">
                        ${warnings
                            .map(item => `• ${hsk_excel_escape(item)}`)
                            .join("<br>")}
                    </div>
                `
                : "";

            const summary = `
                <div style="line-height:1.8">
                    <b>${__("Định dạng")}:</b>
                    ${hsk_excel_escape(result.format || "")}<br>

                    <b>${__("Mã khuôn")}:</b>
                    ${hsk_excel_escape(frm.doc.name)}<br>

                    <b>${__("Dòng kỹ thuật")}:</b>
                    ${hsk_excel_int(result.technical_rows)}<br>

                    <b>${__("Dòng sản phẩm")}:</b>
                    ${hsk_excel_int(result.product_rows)}<br>

                    <b>${__("Thông tin khác")}:</b>
                    ${hsk_excel_int(result.other_rows)}<br>

                    <b>${__("Lịch sử xử lý")}:</b>
                    ${hsk_excel_int(result.history_rows)}

                    ${warningHtml}
                </div>
            `;

            frappe.confirm(
                `${summary}<br><b>${__("Xác nhận cập nhật hồ sơ này?")}</b>`,
                () => hsk_excel_import(frm, fileUrl)
            );
        },
    });
}

function hsk_excel_import(frm, fileUrl) {
    frappe.call({
        method: [
            "htmp_mold.htmp_mold.doctype.ho_so_khuon",
            "excel_source_import.import_excel_source",
        ].join("."),
        args: {
            file_url: fileUrl,
            current_mold: frm.doc.name,
            replace_products: 1,
        },
        freeze: true,
        freeze_message: __("Đang cập nhật hồ sơ khuôn..."),
        callback(response) {
            const result = response.message || {};
            const warnings = result.warnings || [];

            let message = `
                <div style="line-height:1.8">
                    <b>${__("Hồ sơ tạo mới")}:</b>
                    ${hsk_excel_int(result.created)}<br>

                    <b>${__("Hồ sơ cập nhật")}:</b>
                    ${hsk_excel_int(result.updated)}<br>

                    <b>${__("Sản phẩm đã ghi")}:</b>
                    ${hsk_excel_int(result.products)}<br>

                    <b>${__("Thông tin khác chưa ghi")}:</b>
                    ${hsk_excel_int(result.skipped_other_rows)}<br>

                    <b>${__("Lịch sử chưa ghi")}:</b>
                    ${hsk_excel_int(result.skipped_history_rows)}
                </div>
            `;

            if (warnings.length) {
                message += `
                    <div class="alert alert-warning" style="margin-top:12px">
                        ${warnings
                            .map(item => `• ${hsk_excel_escape(item)}`)
                            .join("<br>")}
                    </div>
                `;
            }

            frappe.msgprint({
                title: __("Import hoàn tất"),
                indicator: warnings.length ? "orange" : "green",
                message,
            });

            frm.reload_doc();
        },
    });
}

function hsk_excel_open_view(frm) {
    hsk_excel_inject_style();

    const dialog = new frappe.ui.Dialog({
        title: `Hồ sơ khuôn – ${hsk_excel_escape(
            hsk_excel_value(frm, "ma_khuon") || frm.doc.name
        )}`,
        size: "extra-large",
        fields: [
            {
                fieldtype: "HTML",
                fieldname: "content",
            },
        ],
        primary_action_label: __("Đóng"),
        primary_action() {
            dialog.hide();
        },
    });

    dialog.fields_dict.content.$wrapper.html(
        hsk_excel_build_view(frm)
    );
    dialog.show();
}

function hsk_excel_build_view(frm) {
    const products = frm.doc.danh_sach_san_pham || [];

    const supplierRows = [
        ["Khách hàng", hsk_excel_value(frm, "khach_hang_nguon", "khach_hang"), "Model", hsk_excel_value(frm, "model")],
        ["Mã khuôn", hsk_excel_value(frm, "ma_khuon") || frm.doc.name, "Mã HI", hsk_excel_value(frm, "ma_hi")],
        ["Tên khuôn", hsk_excel_value(frm, "ten_khuon"), "Die no", hsk_excel_value(frm, "die_no")],
        ["Loại khuôn", hsk_excel_value(frm, "loai_khuon"), "Số cavity", hsk_excel_value(frm, "tong_so_cavity")],
        ["Loại gate", hsk_excel_value(frm, "loai_gate"), "Số cổng hot/runner", hsk_excel_value(frm, "so_cong_hot_runner")],
        ["Ốc nước", hsk_excel_value(frm, "oc_nuoc"), "Số cổng van dầu", hsk_excel_value(frm, "van_dau")],
        ["Trọng lượng khuôn", hsk_excel_unit(hsk_excel_value(frm, "trong_luong"), "kg"), "Kích thước khuôn", hsk_excel_value(frm, "kich_thuoc_khuon")],
        ["Đường kính bạc phun", hsk_excel_value(frm, "duong_kinh_bac_phun"), "Vòng định vị", hsk_excel_unit(hsk_excel_value(frm, "vong_dinh_vi"), "mm")],
        ["Loại bề mặt", hsk_excel_value(frm, "loai_be_mat"), "Vật liệu lõi", hsk_excel_value(frm, "vat_lieu_loi_khuon")],
        ["Insert", hsk_excel_value(frm, "insert_sets"), "Lifter", hsk_excel_value(frm, "lifter")],
        ["Slider", hsk_excel_value(frm, "slider"), "Chốt date", hsk_excel_value(frm, "chot_date")],
        ["Date năm/tháng/ngày", [hsk_excel_value(frm, "date_year"), hsk_excel_value(frm, "date_month"), hsk_excel_value(frm, "date_day")].filter(Boolean).join(" / "), "Connector", hsk_excel_value(frm, "connector")],
        ["Cuộn cắt khí", hsk_excel_value(frm, "cuon_cat_khi"), "Nhiệt độ khuôn", hsk_excel_value(frm, "nhiet_do_khuon")],
        ["Màu nhựa", hsk_excel_value(frm, "mau_nhua"), "Tính chất nhựa", hsk_excel_value(frm, "tinh_chat_nhua")],
    ];

    const maintenanceRows = [
        ["Ngày nhận khuôn", hsk_excel_date(hsk_excel_value(frm, "ngay_nhan")), "Phân loại HSK", hsk_excel_value(frm, "phan_loai_hsk")],
        ["Vị trí HSK", hsk_excel_value(frm, "vi_tri_hsk"), "Vị trí khuôn", hsk_excel_value(frm, "vi_tri_khuon_nguon", "vi_tri_khuon")],
        ["Tình trạng khuôn", hsk_excel_value(frm, "tinh_trang_khuon"), "Trạng thái", hsk_excel_value(frm, "trang_thai_nguon", "trang_thai")],
        ["Thời điểm phát sinh", hsk_excel_value(frm, "thoi_diem_phat_sinh"), "Ngày phát sinh NG", hsk_excel_date(hsk_excel_value(frm, "ngay_phat_sinh_ng"))],
        ["Lỗi NG", hsk_excel_value(frm, "loi_ng"), "Nguyên nhân", hsk_excel_value(frm, "nguyen_nhan_ng")],
        ["Phương án sửa", hsk_excel_value(frm, "phuong_an_sua_ng"), "Nơi sửa", hsk_excel_value(frm, "noi_sua_ng")],
        ["Ngày sửa xong", hsk_excel_date(hsk_excel_value(frm, "ngay_sua_xong_ng")), "TG bảo trì tối đa", hsk_excel_unit(hsk_excel_value(frm, "chu_ky_bao_duong_ngay"), "ngày")],
        ["Shot bảo hành", hsk_excel_int(hsk_excel_value(frm, "shot_bao_hanh")), "Tổng số shot", hsk_excel_int(hsk_excel_value(frm, "tong_so_shot"))],
        ["Ngày sản xuất cuối", hsk_excel_date(hsk_excel_value(frm, "ngay_san_xuat_cuoi")), "Ngày BD gần nhất", hsk_excel_date(hsk_excel_value(frm, "ngay_bd_gan_nhat"))],
        ["Shot BD gần nhất", hsk_excel_int(hsk_excel_value(frm, "so_shot_bd_gan_nhat")), "Shot sau BD", hsk_excel_int(hsk_excel_value(frm, "so_shot_hien_tai"))],
        ["Số shot bảo trì", hsk_excel_int(hsk_excel_value(frm, "chu_ky_bao_duong_shot")), "Điểm chú ý bảo trì", hsk_excel_value(frm, "diem_chu_y_bao_tri")],
        ["Điểm chú ý đặc biệt", hsk_excel_value(frm, "diem_chu_y_dac_biet"), "Ghi chú", hsk_excel_value(frm, "ghi_chu_chung")],
    ];

    const technicalRows = [
        ["SL kìm cắt gate", hsk_excel_value(frm, "sl_kim_cat_gate_tu_dong"), "SL timer", hsk_excel_value(frm, "sl_timer")],
        ["Loại timer", hsk_excel_value(frm, "loai_timer"), "Nhiệt độ sấy", hsk_excel_value(frm, "nhiet_do_say")],
        ["Thời gian timer", hsk_excel_value(frm, "thoi_gian_timer"), "Sấy nhựa", hsk_excel_value(frm, "say_nhua")],
        ["Ngày bắt đầu làm khuôn", hsk_excel_date(hsk_excel_value(frm, "ngay_bat_dau_lam_khuon")), "Ngày bảo hành gần nhất", hsk_excel_date(hsk_excel_value(frm, "ngay_bao_hanh_gan_nhat"))],
        ["Chiều dài đẩy thoát SP", hsk_excel_value(frm, "chieu_dai_day_thoat_sp"), "Áp lực phun lớn nhất", hsk_excel_value(frm, "ap_luc_phun_lon_nhat")],
        ["Áp lực nén lớn nhất", hsk_excel_value(frm, "ap_luc_nen_lon_nhat"), "Máy ổn định nhiệt", hsk_excel_value(frm, "loai_may_on_dinh_nhiet")],
        ["Thời gian sấy tối thiểu", hsk_excel_value(frm, "thoi_gian_say_toi_thieu"), "Loại máy sấy", hsk_excel_value(frm, "loai_may_say")],
        ["Bơm chiller", hsk_excel_value(frm, "sl_may_bom_chiller"), "Bơm nước nóng", hsk_excel_value(frm, "sl_may_bom_nuoc_nong")],
        ["Bơm dầu", hsk_excel_value(frm, "sl_may_bom_dau"), "Limit 3.0 giàn đẩy", hsk_excel_value(frm, "limit_30_gian_day")],
        ["Limit 3.0 slider", hsk_excel_value(frm, "limit_30_slider"), "Limit 2.5 giàn đẩy", hsk_excel_value(frm, "limit_25_gian_day")],
        ["Limit 2.5 slider", hsk_excel_value(frm, "limit_25_slider"), "", ""],
    ];

    return `
        <div class="hsk-xl-page">
            <div class="hsk-xl-header">
                <div>
                    <div class="hsk-xl-eyebrow">HỒ SƠ KHUÔN</div>
                    <h3>${hsk_excel_escape(hsk_excel_value(frm, "ma_khuon") || frm.doc.name)}</h3>
                    <div>${hsk_excel_escape(hsk_excel_value(frm, "ten_khuon") || "Chưa có tên khuôn")}</div>
                </div>
                <div class="hsk-xl-status">
                    ${hsk_excel_escape(hsk_excel_value(frm, "tinh_trang_khuon", "trang_thai"))}
                </div>
            </div>

            ${hsk_excel_section("Thông tin NMD cung cấp", supplierRows, "blue")}
            ${hsk_excel_section("Thông tin bảo trì khuôn cập nhật", maintenanceRows, "amber")}
            ${hsk_excel_section("Thông số kỹ thuật", technicalRows, "teal")}
            ${hsk_excel_products(products)}
        </div>
    `;
}

function hsk_excel_section(title, rows, tone) {
    return `
        <section class="hsk-xl-section hsk-xl-${tone}">
            <div class="hsk-xl-section-title">${hsk_excel_escape(title)}</div>
            <table class="hsk-xl-table">
                <tbody>
                    ${rows.map(row => `
                        <tr>
                            <th>${hsk_excel_escape(row[0])}</th>
                            <td>${hsk_excel_display(row[1])}</td>
                            <th>${hsk_excel_escape(row[2])}</th>
                            <td>${hsk_excel_display(row[3])}</td>
                        </tr>
                    `).join("")}
                </tbody>
            </table>
        </section>
    `;
}

function hsk_excel_products(products) {
    const rows = products.length
        ? products.map((row, index) => `
            <tr>
                <td>${index + 1}</td>
                <td>${hsk_excel_display(row.ma_san_pham || row.ma_hang || row.item_code || row.san_pham)}</td>
                <td>${hsk_excel_display(row.id_cap || row.cap_id)}</td>
                <td>${hsk_excel_display(row.chu_ky || row.chu_ky_san_xuat || row.cycle_time)}</td>
                <td>${hsk_excel_display(row.chinh_phu || row.san_pham_chinh || row.la_san_pham_chinh)}</td>
                <td>${hsk_excel_display(row.so_cavity || row.cavity || row.so_long_khuon)}</td>
            </tr>
        `).join("")
        : `<tr><td colspan="6" class="text-muted">Chưa có sản phẩm</td></tr>`;

    return `
        <section class="hsk-xl-section hsk-xl-purple">
            <div class="hsk-xl-section-title">Sản phẩm theo khuôn</div>
            <div class="hsk-xl-scroll">
                <table class="hsk-xl-table hsk-xl-products">
                    <thead>
                        <tr>
                            <th>STT</th>
                            <th>Mã sản phẩm</th>
                            <th>ID cặp</th>
                            <th>Chu kỳ</th>
                            <th>Chính/phụ</th>
                            <th>Số cavity</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        </section>
    `;
}

function hsk_excel_value(frm, ...fieldnames) {
    for (const fieldname of fieldnames) {
        const value = frm.doc[fieldname];
        if (value !== null && value !== undefined && value !== "") {
            return value;
        }
    }
    return "";
}

function hsk_excel_display(value) {
    if (value === null || value === undefined || value === "") {
        return `<span class="text-muted">—</span>`;
    }
    return hsk_excel_escape(value);
}

function hsk_excel_escape(value) {
    return $("<div>")
        .text(value === null || value === undefined ? "" : String(value))
        .html();
}

function hsk_excel_int(value) {
    const number = Number(value || 0);
    return Number.isFinite(number)
        ? new Intl.NumberFormat("vi-VN").format(number)
        : hsk_excel_escape(value);
}

function hsk_excel_date(value) {
    if (!value) {
        return "";
    }
    return frappe.datetime.str_to_user(value);
}

function hsk_excel_unit(value, unit) {
    if (value === null || value === undefined || value === "") {
        return "";
    }
    return `${value} ${unit}`;
}

function hsk_excel_inject_style() {
    if (document.getElementById("hsk-xl-style")) {
        return;
    }

    $("<style>", {
        id: "hsk-xl-style",
        text: `
            .hsk-xl-page { padding: 4px; background: #f8fafc; }
            .hsk-xl-header { display:flex; justify-content:space-between; gap:16px; align-items:flex-start; background:#fff; padding:18px; border:1px solid #e2e8f0; border-radius:12px; margin-bottom:14px; }
            .hsk-xl-header h3 { margin:2px 0 4px; font-size:22px; }
            .hsk-xl-eyebrow { font-size:11px; font-weight:700; letter-spacing:.12em; color:#64748b; }
            .hsk-xl-status { padding:7px 12px; border-radius:999px; background:#ecfdf3; color:#027a48; font-weight:700; }
            .hsk-xl-section { background:#fff; border:1px solid #e2e8f0; border-radius:12px; overflow:hidden; margin-bottom:14px; }
            .hsk-xl-section-title { padding:10px 14px; font-weight:700; border-bottom:1px solid #e2e8f0; }
            .hsk-xl-blue .hsk-xl-section-title { background:#eff6ff; color:#1d4ed8; }
            .hsk-xl-amber .hsk-xl-section-title { background:#fffbeb; color:#b45309; }
            .hsk-xl-teal .hsk-xl-section-title { background:#f0fdfa; color:#0f766e; }
            .hsk-xl-purple .hsk-xl-section-title { background:#f5f3ff; color:#6d28d9; }
            .hsk-xl-table { width:100%; border-collapse:collapse; table-layout:fixed; }
            .hsk-xl-table th, .hsk-xl-table td { padding:9px 11px; border-right:1px solid #e2e8f0; border-bottom:1px solid #e2e8f0; vertical-align:top; word-break:break-word; }
            .hsk-xl-table th { width:18%; background:#f8fafc; color:#475569; font-weight:600; }
            .hsk-xl-table td { width:32%; color:#0f172a; }
            .hsk-xl-products th, .hsk-xl-products td { width:auto; }
            .hsk-xl-products thead th { background:#f8fafc; }
            .hsk-xl-scroll { overflow-x:auto; }
            @media (max-width: 768px) {
                .hsk-xl-header { flex-direction:column; }
                .hsk-xl-table { min-width:760px; }
                .hsk-xl-section { overflow-x:auto; }
            }
        `,
    }).appendTo("head");
}