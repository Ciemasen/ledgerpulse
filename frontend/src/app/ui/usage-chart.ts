import { Component, computed, input, signal } from '@angular/core';
import { formatNumber, formatShortDate } from '../core/format';
import { DailyUsagePoint } from '../core/models';

interface ChartBar {
  date: string;
  label: string;
  events: number;
  x: number;
  y: number;
  width: number;
  height: number;
  exceedsQuota: boolean;
}

@Component({
  selector: 'app-usage-chart',
  standalone: true,
  template: `
    <div class="relative select-none">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex items-center gap-4" style="color: var(--lp-ink-muted)">
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-sm" style="background-color: var(--lp-accent)"></span>
            Daily events
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-sm" style="background-color: var(--lp-rose)"></span>
            Above daily pace
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span
              class="inline-block w-4 border-t-2 border-dashed"
              style="border-color: var(--lp-amber)"
            ></span>
            Daily quota pace ({{ formatNumber(dailyQuotaPace()) }}/day)
          </span>
        </div>
        <div class="lp-mono-num font-medium" style="color: var(--lp-ink-muted)">
          14-day avg: {{ formatNumber(dailyAverage()) }}/day
        </div>
      </div>

      @if (points().length === 0) {
        <div
          class="flex h-56 items-center justify-center rounded-lg border border-dashed text-sm"
          style="border-color: var(--lp-border-strong); color: var(--lp-ink-subtle)"
        >
          No usage data recorded for this billing window yet.
        </div>
      } @else {
        <div class="relative">
          <svg
            class="h-60 w-full overflow-visible"
            [attr.viewBox]="'0 0 ' + viewWidth + ' ' + viewHeight"
            role="img"
            aria-label="14-day metered usage bar chart"
          >
            <!-- Horizontal gridlines -->
            @for (tick of yTicks(); track tick.y) {
              <line
                [attr.x1]="padLeft"
                [attr.x2]="viewWidth - padRight"
                [attr.y1]="tick.y"
                [attr.y2]="tick.y"
                stroke="var(--lp-border)"
                stroke-width="1"
              />
              <text
                [attr.x]="padLeft - 8"
                [attr.y]="tick.y + 4"
                text-anchor="end"
                fill="var(--lp-ink-subtle)"
                font-size="10"
                class="lp-mono-num"
              >
                {{ formatNumber(tick.value) }}
              </text>
            }

            <!-- Daily quota pace threshold line -->
            @if (thresholdY() !== null) {
              <line
                [attr.x1]="padLeft"
                [attr.x2]="viewWidth - padRight"
                [attr.y1]="thresholdY()"
                [attr.y2]="thresholdY()"
                stroke="var(--lp-amber)"
                stroke-width="1.5"
                stroke-dasharray="5 4"
              />
            }

            <!-- Bars -->
            @for (bar of bars(); track bar.date; let idx = $index) {
              <g
                class="cursor-pointer"
                (mouseenter)="hoveredIndex.set(idx)"
                (mouseleave)="hoveredIndex.set(null)"
                (focus)="hoveredIndex.set(idx)"
                (blur)="hoveredIndex.set(null)"
                tabindex="0"
                [attr.aria-label]="bar.label + ': ' + formatNumber(bar.events) + ' events'"
              >
                <!-- Hover column highlight -->
                @if (hoveredIndex() === idx) {
                  <rect
                    [attr.x]="bar.x - 4"
                    [attr.y]="padTop"
                    [attr.width]="bar.width + 8"
                    [attr.height]="plotHeight"
                    rx="6"
                    fill="var(--lp-accent-soft)"
                  />
                }
                <rect
                  [attr.x]="bar.x"
                  [attr.y]="bar.y"
                  [attr.width]="bar.width"
                  [attr.height]="bar.height"
                  rx="4"
                  [attr.fill]="
                    bar.exceedsQuota ? 'var(--lp-rose)' : 'var(--lp-accent)'
                  "
                  [attr.opacity]="
                    hoveredIndex() === null || hoveredIndex() === idx ? 1 : 0.45
                  "
                  class="transition-opacity duration-150"
                />
                @if (idx % 2 === 0 || idx === bars().length - 1) {
                  <text
                    [attr.x]="bar.x + bar.width / 2"
                    [attr.y]="viewHeight - 8"
                    text-anchor="middle"
                    fill="var(--lp-ink-subtle)"
                    font-size="10"
                  >
                    {{ bar.label }}
                  </text>
                }
              </g>
            }
          </svg>

          <!-- Floating interactive tooltip -->
          @if (hoveredBar(); as active) {
            <div
              class="pointer-events-none absolute top-2 right-2 rounded-lg px-3 py-2 text-xs shadow-lg"
              style="
                background-color: var(--lp-surface);
                border: 1px solid var(--lp-border-strong);
                box-shadow: var(--lp-shadow-elevated);
              "
            >
              <div class="font-semibold" style="color: var(--lp-ink)">
                {{ active.label }}
                <span class="font-normal" style="color: var(--lp-ink-subtle)">
                  ({{ active.date }})
                </span>
              </div>
              <div class="mt-1 flex items-center justify-between gap-4">
                <span style="color: var(--lp-ink-muted)">Events</span>
                <span class="lp-mono-num font-semibold" style="color: var(--lp-ink)">
                  {{ formatNumber(active.events) }}
                </span>
              </div>
              <div class="flex items-center justify-between gap-4">
                <span style="color: var(--lp-ink-muted)">14-day avg</span>
                <span class="lp-mono-num" style="color: var(--lp-ink-muted)">
                  {{ formatNumber(dailyAverage()) }}
                </span>
              </div>
              <div class="flex items-center justify-between gap-4">
                <span style="color: var(--lp-ink-muted)">Daily pace</span>
                <span
                  class="lp-mono-num font-medium"
                  [style.color]="
                    active.exceedsQuota ? 'var(--lp-rose)' : 'var(--lp-emerald)'
                  "
                >
                  {{ active.exceedsQuota ? 'Above pace' : 'Within pace' }}
                </span>
              </div>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class UsageChart {
  readonly points = input<DailyUsagePoint[]>([]);
  readonly includedMonthlyEvents = input<number>(10000);

  readonly hoveredIndex = signal<number | null>(null);

  protected readonly viewWidth = 680;
  protected readonly viewHeight = 230;
  protected readonly padTop = 14;
  protected readonly padRight = 14;
  protected readonly padBottom = 28;
  protected readonly padLeft = 52;
  protected readonly plotHeight = this.viewHeight - this.padTop - this.padBottom;
  protected readonly formatNumber = formatNumber;

  readonly dailyQuotaPace = computed(() =>
    Math.max(1, Math.round(this.includedMonthlyEvents() / 30))
  );

  readonly dailyAverage = computed(() => {
    const pts = this.points();
    if (pts.length === 0) {
      return 0;
    }
    const sum = pts.reduce((acc, p) => acc + p.events, 0);
    return Math.round(sum / pts.length);
  });

  readonly maxScale = computed(() => {
    const maxPoint = this.points().reduce((max, p) => Math.max(max, p.events), 0);
    const pace = this.dailyQuotaPace();
    const ceiling = Math.max(maxPoint, pace * 1.15, 100);
    return Math.ceil(ceiling / 100) * 100;
  });

  readonly yTicks = computed(() => {
    const max = this.maxScale();
    const steps = 4;
    return Array.from({ length: steps + 1 }, (_, i) => {
      const ratio = i / steps;
      const value = Math.round(max * (1 - ratio));
      const y = this.padTop + this.plotHeight * ratio;
      return { value, y };
    });
  });

  readonly thresholdY = computed<number | null>(() => {
    const max = this.maxScale();
    const pace = this.dailyQuotaPace();
    if (max <= 0 || pace <= 0) {
      return null;
    }
    const ratio = Math.min(1, pace / max);
    return this.padTop + this.plotHeight * (1 - ratio);
  });

  readonly bars = computed<ChartBar[]>(() => {
    const pts = this.points();
    if (pts.length === 0) {
      return [];
    }
    const max = this.maxScale();
    const pace = this.dailyQuotaPace();
    const plotWidth = this.viewWidth - this.padLeft - this.padRight;
    const slotWidth = plotWidth / pts.length;
    const barWidth = Math.max(10, Math.min(30, slotWidth * 0.62));

    return pts.map((p, idx) => {
      const ratio = max > 0 ? Math.min(1, p.events / max) : 0;
      const height = Math.max(p.events > 0 ? 3 : 1, this.plotHeight * ratio);
      const x = this.padLeft + idx * slotWidth + (slotWidth - barWidth) / 2;
      const y = this.padTop + this.plotHeight - height;
      return {
        date: p.date,
        label: formatShortDate(p.date),
        events: p.events,
        x,
        y,
        width: barWidth,
        height,
        exceedsQuota: p.events > pace,
      };
    });
  });

  readonly hoveredBar = computed<ChartBar | null>(() => {
    const idx = this.hoveredIndex();
    if (idx === null) {
      return null;
    }
    return this.bars()[idx] ?? null;
  });
}
