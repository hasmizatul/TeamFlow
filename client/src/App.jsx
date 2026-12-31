
import React, { useEffect, useMemo, useState } from 'react';
import { api } from './api.js';

const COLUMNS = {
  todo: 'To do',
  doing: 'In progress',
  done: 'Completed'
};

const getValues = e => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.target));
};

const run = fn => fn().catch(err => alert(err.message));

const today = new Date().toLocaleDateString('en-CA');

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.user || 'null');
    } catch {
      return null;
    }
  });

  return user
    ? <Dashboard user={user} onLogout={() => {
        localStorage.clear();
        setUser(null);
      }} />
    : <Auth onLogin={setUser} />;
}

function Auth({ onLogin }) {
  const [register, setRegister] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = e => {
    const body = getValues(e);
    setLoading(true);

    run(async () => {
      const result = await api(
        register ? '/register' : '/login',
        'POST',
        body
      );

      localStorage.token = result.token;
      localStorage.user = JSON.stringify(result.user);
      onLogin(result.user);
    }).finally(() => setLoading(false));
  };

  return (
    <div className="auth-page">
      <form className="auth" onSubmit={submit}>
        <div className="brand-mark">TF</div>
        <span className="eyebrow">WORK SMARTER TOGETHER</span>
        <h1>Welcome to TeamFlow</h1>
        <p className="muted">
          Manage projects, collaborate and get things done.
        </p>

        {register && (
          <label>
            Full name
            <input name="name" placeholder="Your name" required />
          </label>
        )}

        <label>
          Email address
          <input name="email" type="email" placeholder="name@email.com" required />
        </label>

        <label>
          Password
          <input name="password" type="password"
            placeholder="At least 8 characters"
            minLength="8" required />
        </label>

        <button className="primary-btn" disabled={loading}>
          {loading ? 'Please wait...' : register ? 'Create account' : 'Sign in'}
        </button>

        <button type="button" className="text-btn"
          onClick={() => setRegister(!register)}>
          {register ? 'Already have an account? Sign in' : 'New to TeamFlow? Create account'}
        </button>
      </form>
    </div>
  );
}

function Dashboard({ user, onLogout }) {
  const [projects, setProjects] = useState([]);
  const [pid, setPid] = useState(null);
  const [notes, setNotes] = useState([]);
  const [users, setUsers] = useState([]);
  const [showUsers, setShowUsers] = useState(false);
  const [dark, setDark] = useState(localStorage.theme === 'dark');
  const [newProject, setNewProject] = useState('');
  const [search, setSearch] = useState('');

  const current = projects.find(p => p.id === pid);

  const load = () => run(async () => {
    setProjects(await api('/projects'));
    setNotes(await api('/notifications'));
  });

  useEffect(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    localStorage.theme = dark ? 'dark' : 'light';
  }, [dark]);

  const addProject = e => {
    e.preventDefault();
    if (!newProject.trim()) return;

    run(async () => {
      const p = await api('/projects', 'POST', { name: newProject.trim() });
      setNewProject('');
      await load();
      setPid(p.id);
    });
  };

  const toggleUsers = () => run(async () => {
    if (showUsers) {
      setShowUsers(false);
      return;
    }
    setUsers(await api('/users'));
    setShowUsers(true);
  });

  const setRole = (id, role) => run(async () => {
    await api(`/users/${id}`, 'PATCH', { role });
    setUsers(await api('/users'));
  });

  const markRead = () => run(async () => {
    await api('/notifications/read', 'POST');
    setNotes([]);
  });

  return (
    <div className={`app-shell ${dark ? 'dark' : ''}`}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">TF</div>
          <span>TeamFlow</span>
        </div>

        <div className="profile">
          <div className="avatar">{user.name?.charAt(0).toUpperCase()}</div>
          <div>
            <strong>{user.name}</strong>
            <small>{user.role} account</small>
          </div>
        </div>

        <div className="side-label">WORKSPACE</div>

        <button className={!pid ? 'nav-item active' : 'nav-item'}
          onClick={() => { setPid(null); setShowUsers(false); }}>
          <span>▦</span> Overview
        </button>

        <div className="side-label project-label">
          YOUR PROJECTS
          <span>{projects.length}</span>
        </div>

        <div className="project-nav">
          {projects.map(p => (
            <button key={p.id}
              className={pid === p.id ? 'nav-item active' : 'nav-item'}
              onClick={() => { setPid(p.id); setShowUsers(false); }}>
              <span className="project-dot">●</span>
              <span className="project-name">{p.name}</span>
            </button>
          ))}
          {!projects.length && <small className="empty-side">No projects yet</small>}
        </div>

        <form className="new-project-form" onSubmit={addProject}>
          <input value={newProject}
            onChange={e => setNewProject(e.target.value)}
            placeholder="+ New project" required />
          <button className="primary-btn">Add project</button>
        </form>

        {user.role === 'admin' && (
          <button className="nav-item" onClick={toggleUsers}>
            <span>♙</span> Manage users
          </button>
        )}

        <div className="sidebar-bottom">
          <button className="nav-item" onClick={() => setDark(!dark)}>
            <span>{dark ? '☀' : '☾'}</span>
            {dark ? 'Light mode' : 'Dark mode'}
          </button>
          <button className="nav-item logout" onClick={onLogout}>
            <span>↪</span> Log out
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <span className="eyebrow">WORKSPACE / TEAMFLOW</span>
            <h2>{showUsers ? 'Team management' : current?.name || 'Overview'}</h2>
          </div>

          <div className="top-actions">
            <button className="icon-btn" title="Toggle theme"
              onClick={() => setDark(!dark)}>
              {dark ? '☀' : '☾'}
            </button>
            <button className="notification-btn"
              onClick={() => document.getElementById('notifications')?.scrollIntoView({ behavior: 'smooth' })}>
              ♧ <span>{notes.length}</span>
            </button>
            <div className="top-avatar">{user.name?.charAt(0).toUpperCase()}</div>
          </div>
        </header>

        <section className="notification-panel" id="notifications">
          <details>
            <summary>
              <span>♧ Notifications</span>
              <span className="notification-count">{notes.length} new</span>
            </summary>
            {notes.length ? (
              <>
                <ul>{notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
                <button className="small-btn" onClick={markRead}>Mark as read</button>
              </>
            ) : <p className="muted">You're all caught up!</p>}
          </details>
        </section>

        {showUsers ? (
          <section className="content-card">
            <h3>Manage workspace members</h3>
            <p className="muted">Manage user access and account roles.</p>
            {users.map(u => (
              <div className="user-row" key={u.id}>
                <div className="avatar">{u.name?.charAt(0).toUpperCase()}</div>
                <strong>{u.name}</strong>
                <select value={u.role} disabled={u.id === user.id}
                  onChange={e => setRole(u.id, e.target.value)}>
                  <option value="user">User</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            ))}
          </section>
        ) : current ? (
          <ProjectView
            project={current}
            user={user}
            search={search}
            setSearch={setSearch}
            onDelete={() => {
              if (confirm('Delete this project?')) {
                run(async () => {
                  await api(`/projects/${pid}`, 'DELETE');
                  setPid(null);
                  load();
                });
              }
            }}
          />
        ) : (
          <Overview
            projects={projects}
            onSelect={setPid}
            search={search}
            setSearch={setSearch}
          />
        )}
      </main>
    </div>
  );
}

function Overview({ projects, onSelect, search, setSearch }) {
  const [summaries, setSummaries] = useState({});

  useEffect(() => {
    let active = true;

    Promise.all(projects.map(async p => {
      try {
        return [p.id, await api(`/projects/${p.id}`)];
      } catch {
        return [p.id, { tasks: [], members: [] }];
      }
    })).then(results => {
      if (active) setSummaries(Object.fromEntries(results));
    });

    return () => { active = false; };
  }, [projects]);

  const allTasks = Object.values(summaries).flatMap(x => x.tasks || []);
  const completed = allTasks.filter(t => t.status === 'done').length;
  const overdue = allTasks.filter(t =>
    t.status !== 'done' && t.due_date && t.due_date < today
  ).length;

  const visible = projects.filter(p =>
    p.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <div className="welcome-row">
        <div>
          <span className="eyebrow">YOUR WORKSPACE</span>
          <h1>Good to see you!</h1>
          <p className="muted">Here's what's happening with your projects.</p>
        </div>
      </div>

      <div className="stats-grid">
        <Stat title="Total projects" value={projects.length} icon="▦" />
        <Stat title="Total tasks" value={allTasks.length} icon="☷" />
        <Stat title="Completed tasks" value={completed} icon="✓" />
        <Stat title="Overdue tasks" value={overdue} icon="◷" />
      </div>

      <div className="section-heading">
        <div>
          <h3>Your projects</h3>
          <p className="muted">Select a project to manage its tasks.</p>
        </div>
        <input className="search-input" placeholder="Search projects..."
          value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      <div className="project-grid">
        {visible.map(p => {
          const tasks = summaries[p.id]?.tasks || [];
          const done = tasks.filter(t => t.status === 'done').length;
          const progress = tasks.length ? Math.round(done / tasks.length * 100) : 0;

          return (
            <button className="project-card" key={p.id} onClick={() => onSelect(p.id)}>
              <div className="project-card-top">
                <span className="project-icon">▦</span>
                <span className="card-arrow">↗</span>
              </div>
              <h3>{p.name}</h3>
              <p className="muted">{tasks.length} tasks</p>
              <div className="progress-info">
                <span>Progress</span><strong>{progress}%</strong>
              </div>
              <div className="progress-track">
                <div style={{ width: `${progress}%` }} />
              </div>
            </button>
          );
        })}
        {!visible.length && (
          <div className="empty-state">
            <div>▦</div>
            <h3>No projects found</h3>
            <p>Create a project using the sidebar to get started.</p>
          </div>
        )}
      </div>
    </>
  );
}

function Stat({ title, value, icon }) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{title}</span>
        <span className="stat-icon">{icon}</span>
      </div>
      <strong>{value}</strong>
    </div>
  );
}

function ProjectView({ project, user, onDelete, search, setSearch }) {
  const [data, setData] = useState({ tasks: [], members: [] });
  const [filter, setFilter] = useState('all');
  const [showAdd, setShowAdd] = useState(false);

  const base = `/projects/${project.id}`;

  const load = () => run(async () => setData(await api(base)));

  useEffect(() => {
    load();
  }, [project.id]);

  const send = (path, method, body) => run(async () => {
    await api(base + path, method, body);
    load();
  });

  const submit = path => e => {
    const body = getValues(e);
    const form = e.target;

    run(async () => {
      await api(base + path, 'POST', body);
      form.reset();
      setShowAdd(false);
      load();
    });
  };

  const tasks = data.tasks || [];
  const done = tasks.filter(t => t.status === 'done').length;
  const overdue = tasks.filter(t =>
    t.status !== 'done' && t.due_date && t.due_date < today
  ).length;
  const progress = tasks.length ? Math.round(done / tasks.length * 100) : 0;

  const visibleTasks = tasks.filter(t => {
    const matchesSearch = t.title.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = filter === 'all' || t.status === filter;
    return matchesSearch && matchesFilter;
  });

  return (
    <>
      <div className="project-summary">
        <div>
          <span className="eyebrow">PROJECT WORKSPACE</span>
          <h1>{project.name}</h1>
          <p className="muted">Manage your tasks and keep your team moving.</p>
        </div>
        {(project.owner_id === user.id || user.role === 'admin') && (
          <button className="danger-btn" onClick={onDelete}>Delete project</button>
        )}
      </div>

      <div className="stats-grid project-stats">
        <Stat title="Total tasks" value={tasks.length} icon="☷" />
        <Stat title="Completed" value={done} icon="✓" />
        <Stat title="Overdue" value={overdue} icon="◷" />
        <Stat title="Team members" value={data.members.length} icon="♙" />
      </div>

      <div className="progress-card">
        <div className="progress-info">
          <div>
            <strong>Project progress</strong>
            <p className="muted">Based on completed tasks</p>
          </div>
          <strong>{progress}%</strong>
        </div>
        <div className="progress-track large">
          <div style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="toolbar">
        <div>
          <h3>Task board</h3>
          <p className="muted">Organise and track your team's work.</p>
        </div>
        <button className="primary-btn" onClick={() => setShowAdd(!showAdd)}>
          + Add task
        </button>
      </div>

      {showAdd && (
        <form className="add-task-form" onSubmit={submit('/tasks')}>
          <input name="title" placeholder="Task title" required />
          <select name="assignee_id">
            <option value="">Unassigned</option>
            {data.members.map(m => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
          <input name="due_date" type="date" min={today} />
          <button className="primary-btn">Create task</button>
        </form>
      )}

      <div className="toolbar task-toolbar">
        <input className="search-input" placeholder="Search tasks..."
          value={search} onChange={e => setSearch(e.target.value)} />
        <select value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="all">All tasks</option>
          <option value="todo">To do</option>
          <option value="doing">In progress</option>
          <option value="done">Completed</option>
        </select>
      </div>

      <div className="board">
        {Object.entries(COLUMNS).map(([status, label]) => (
          <section className="board-column" key={status}
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              const id = e.dataTransfer.getData('task-id');
              if (id) send(`/tasks/${id}`, 'PATCH', { status });
            }}>
            <div className="column-heading">
              <h3>{label}</h3>
              <span>{visibleTasks.filter(t => t.status === status).length}</span>
            </div>

            {visibleTasks.filter(t => t.status === status).map(t => {
              const late = status !== 'done' && t.due_date && t.due_date < today;
              const member = data.members.find(m => m.id === t.assignee_id);

              return (
                <article key={t.id} className={`task-card ${late ? 'late' : ''}`}
                  draggable onDragStart={e => e.dataTransfer.setData('task-id', t.id)}>
                  <div className="task-card-heading">
                    <strong>{t.title}</strong>
                    <span className={`task-status ${status}`}>{label}</span>
                  </div>

                  <div className="task-meta">
                    <span>♙ {member?.name || 'Unassigned'}</span>
                    {t.due_date && (
                      <span className={late ? 'overdue-text' : ''}>
                        ◷ {late ? 'Overdue · ' : ''}{t.due_date}
                      </span>
                    )}
                  </div>

                  <div className="task-actions">
                    <select value={status}
                      onChange={e => send(`/tasks/${t.id}`, 'PATCH', { status: e.target.value })}>
                      {Object.entries(COLUMNS).map(([v, l]) => (
                        <option key={v} value={v}>{l}</option>
                      ))}
                    </select>
                    <button className="delete-task"
                      onClick={() => {
                        if (confirm('Delete this task?')) {
                          send(`/tasks/${t.id}`, 'DELETE');
                        }
                      }}>Delete</button>
                  </div>
                </article>
              );
            })}

            {!visibleTasks.some(t => t.status === status) && (
              <div className="column-empty">Drop tasks here</div>
            )}
          </section>
        ))}
      </div>

      <section className="members-card">
        <div>
          <h3>Project members</h3>
          <p className="muted">Invite registered users to collaborate.</p>
        </div>
        <div className="member-list">
          {data.members.map(m => (
            <span className="member-chip" key={m.id}>
              <span className="avatar small">{m.name?.charAt(0).toUpperCase()}</span>
              {m.name}
            </span>
          ))}
        </div>
        <form className="invite-form" onSubmit={submit('/members')}>
          <input name="email" type="email" placeholder="Teammate's email" required />
          <button className="secondary-btn">+ Add member</button>
        </form>
      </section>
    </>
  );
}
