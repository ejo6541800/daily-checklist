cd /workspace/housekeeping-netlify && python3 - <<'PY'
p="src/HousekeepingApp.tsx"
s=open(p,encoding="utf8").read()
def rep(old,new,count=1):
    global s
    assert s.count(old)==count, (old[:60], s.count(old))
    s=s.replace(old,new)

rep('''const RING_RADIUS = 28;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
''','')
rep('''type Tab = "today" | "calendar" | "schedule";
''','''type Tab = "today" | "calendar" | "schedule";

const TAB_TITLES: Record<Tab, string> = {
  today: "今日清單",
  calendar: "打卡曆",
  schedule: "小計畫",
};
''')
rep('''  const progress = totalCount === 0 ? 0 : doneCount / totalCount;
  const ringOffset = RING_CIRCUMFERENCE * (1 - progress);
''','')
rep('''        <h1 className="page-title">公主今日清單</h1>
        <button''','''        <h1 className="page-title">{TAB_TITLES[tab]}</h1>
        <div className="top-bar-actions">
        {tab === "today" ? <span className="streak-pill header-streak">{streakLabel}</span> : null}
        <button''')
rep('''        >
          <IconLock locked={pinEnabled} />
        </button>
      </header>''','''        >
          <IconLock locked={pinEnabled} />
        </button>
        </div>
      </header>''')

start=s.index('            <section className="card status-card">')
end=s.index('            {rest ? (\n              <section className="card travel-card">')
new_top='''            <div className="date-bar" ref={dateBarRef}>
              <div className="date-bar-inner">
                {dateKeys.map((dateKey) => (
                  <button
                    key={dateKey}
                    type="button"
                    data-date={dateKey}
                    className={"date-tab" + (dateKey === selectedKey ? " active" : "")}
                    onClick={() => selectDate(dateKey)}
                  >
                    {dateBarLabel(dateKey, todayKey)}
                  </button>
                ))}
              </div>
            </div>

            <div className="day-meta">
              <span className="day-meta-text">
                {formatDateText(selectedKey)}
                {plan?.reminderText ? " · " + plan.reminderText : ""}
              </span>
              <span className="day-meta-right">
                {!rest && totalCount > 0 ? (
                  <span className="day-count" aria-label={"完成 " + doneCount + "/" + totalCount}>
                    {doneCount}/{totalCount}
                  </span>
                ) : null}
                <button type="button" className="edit-day-button" onClick={() => setEditorOpen(true)}>
                  調整
                </button>
              </span>
            </div>

'''
s=s[:start]+new_top+s[end:]

rep('''                          <span className="task-tag">{task.tag}</span>''','''                          {task.tag && task.tag !== "每天" ? <span className="task-tag">{task.tag}</span> : null}''')

rep('''            {!rest ? (
              <button type="button" className="secondary-button" onClick={() => setAddOpen(true)}>
                ＋ 加一件小事
              </button>
            ) : null}

            {!rest && plan && plan.tasks.length > 0 ? (
              <button type="button" className="primary-button" onClick={toggleDay}>
                {dayComplete ? "重勾" : "全部搞定"}
              </button>
            ) : null}

            <p className="save-hint" aria-live="polite">
              {saveHint}
            </p>''','''            {!rest ? (
              <div className="action-row">
                <button type="button" className="secondary-button" onClick={() => setAddOpen(true)}>
                  ＋ 加小事
                </button>
                {plan && plan.tasks.length > 0 ? (
                  <button type="button" className="primary-button" onClick={toggleDay}>
                    {dayComplete ? "重勾" : "全部搞定"}
                  </button>
                ) : null}
              </div>
            ) : null}

            <p className={"save-hint" + (saveHint ? " show" : "")} aria-live="polite">
              {saveHint}
            </p>''')

rep('''                <h2 className="panel-title">
                  {schedMonth + " 月接下來"}
                </h2>''','''                <h2 className="month-title">
                  {schedYear} 年 {schedMonth} 月
                </h2>''')
rep('''              <p className="panel-subtitle">
                {schedYear} 年 {schedMonth} 月
              </p>
''','')

start=s.index('      <div className="stats-grid">')
end=s.index('      <section className="card panel-card">\n        <div className="month-nav">\n          <button type="button" onClick={onPrev}')
s=s[:start]+'''      <div className="stats-strip" role="group" aria-label="打卡統計">
        <div className="stat-item">
          <span className="stat-value">{streakDays}</span>
          <span className="stat-label">連續天數</span>
        </div>
        <div className="stat-item">
          <span className="stat-value">{stats.completedDays}</span>
          <span className="stat-label">本月完成</span>
        </div>
        <div className="stat-item">
          <span className="stat-value">{stats.completionRate}%</span>
          <span className="stat-label">完成率</span>
        </div>
      </div>

'''+s[end:]
open(p,"w",encoding="utf8").write(s)

p="index.html"
s=open(p,encoding="utf8").read()
s=s.replace('content="公主今日清單：每日小事打卡、連續天數與當月紀錄"','content="日常清單：每日小事打卡、連續天數與當月紀錄"')
s=s.replace('<meta name="application-name" content="公主今日清單" />','<meta name="application-name" content="日常清單" />')
s=s.replace('<meta name="apple-mobile-web-app-title" content="公主清單" />','<meta name="apple-mobile-web-app-title" content="日常清單" />')
s=s.replace('<title>公主今日清單</title>','<title>日常清單</title>')
open(p,"w",encoding="utf8").write(s)
p="public/manifest.webmanifest"
s=open(p,encoding="utf8").read().replace('"name": "公主今日清單"','"name": "日常清單"').replace('"short_name": "公主清單"','"short_name": "日常清單"')
open(p,"w",encoding="utf8").write(s)
PY
grep -rn '公主今日清單\|公主清單' src index.html public; grep -n 'status-card\|progress-ring\|stats-grid' src/HousekeepingApp.tsx; echo done