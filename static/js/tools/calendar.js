// 3D 悬浮矩阵日历：支持 3D 翻页切换月份、Z 轴悬浮日期方砖与日期差值速览

import { getSyncedNow } from '../timeSync.js?v=3d3';

export async function init() {
  const el = document.createElement('div');
  el.className = 'cal-widget cal-widget-3d';

  let viewYear = 0;
  let viewMonth = 0;
  let selectedDay = null;

  function describeOffset(year, month, day, today) {
    const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const t1 = new Date(year, month, day).getTime();
    const diffDays = Math.round((t1 - t0) / 86400000);
    if (diffDays === 0) return '今天 · 星轨正中';
    if (diffDays > 0) return `距今还有 ${diffDays} 天`;
    return `已过去 ${Math.abs(diffDays)} 天`;
  }

  function renderCalendar(date = getSyncedNow(), flipDir = 0) {
    const today = getSyncedNow();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth();
    const currentDate = today.getDate();

    viewYear = date.getFullYear();
    viewMonth = date.getMonth();
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();

    if (selectedDay === null || selectedDay > totalDays) {
      selectedDay = (viewYear === currentYear && viewMonth === currentMonth) ? currentDate : 1;
    }

    const flipClass = flipDir > 0 ? ' cal-flip-next' : flipDir < 0 ? ' cal-flip-prev' : '';

    let html = `
      <div class="cal-header">
        <button type="button" id="prev" class="cal-btn" aria-label="上一月">&lt;</button>
        <div class="cal-title-group">
          <strong>${viewYear} 年 ${viewMonth + 1} 月</strong>
          <button type="button" id="calTodayBtn" class="cal-today-btn">今</button>
        </div>
        <button type="button" id="next" class="cal-btn" aria-label="下一月">&gt;</button>
      </div>
      <div class="cal-board-3d${flipClass}">
        <table class="cal-table cal-table-3d">
          <thead>
            <tr><th>日</th><th>一</th><th>二</th><th>三</th><th>四</th><th>五</th><th>六</th></tr>
          </thead>
          <tbody>
    `;

    let day = 1;
    for (let r = 0; r < 6; r++) {
      if (day > totalDays) break;
      html += '<tr>';
      for (let c = 0; c < 7; c++) {
        if ((r === 0 && c < firstDay) || day > totalDays) {
          html += '<td class="cal-empty"></td>';
        } else {
          const isToday = viewYear === currentYear && viewMonth === currentMonth && day === currentDate;
          const isSel = day === selectedDay;
          const classes = ['cal-tile'];
          if (isToday) classes.push('cal-today');
          if (isSel) classes.push('cal-selected');
          html += `<td class="${classes.join(' ')}" data-day="${day}">${day}</td>`;
          day++;
        }
      }
      html += '</tr>';
    }

    const infoText = describeOffset(viewYear, viewMonth, selectedDay, today);
    html += `
          </tbody>
        </table>
      </div>
      <div id="calMeta" class="cal-meta">${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(selectedDay).padStart(2, '0')} · ${infoText}</div>
    `;
    el.innerHTML = html;

    el.querySelector('#prev').addEventListener('click', () => {
      selectedDay = 1;
      renderCalendar(new Date(viewYear, viewMonth - 1, 1), -1);
    });
    el.querySelector('#next').addEventListener('click', () => {
      selectedDay = 1;
      renderCalendar(new Date(viewYear, viewMonth + 1, 1), 1);
    });
    el.querySelector('#calTodayBtn').addEventListener('click', () => {
      const now = getSyncedNow();
      selectedDay = now.getDate();
      renderCalendar(now, 1);
    });

    const metaEl = el.querySelector('#calMeta');
    el.querySelectorAll('td[data-day]').forEach((td) => {
      td.addEventListener('click', () => {
        selectedDay = parseInt(td.dataset.day, 10);
        el.querySelectorAll('td[data-day]').forEach((cell) => {
          cell.classList.toggle('cal-selected', cell === td);
        });
        metaEl.textContent = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(selectedDay).padStart(2, '0')} · ${describeOffset(viewYear, viewMonth, selectedDay, getSyncedNow())}`;
      });
    });
  }

  el.onToolShow = () => {
    renderCalendar(new Date(viewYear, viewMonth, 1), 0);
  };

  renderCalendar();
  return el;
}
