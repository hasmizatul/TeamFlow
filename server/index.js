import express from 'express';
import cors from 'cors';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const { DATABASE_URL, JWT_SECRET, PORT = 4000 } = process.env;
if (!JWT_SECRET) throw new Error('Set JWT_SECRET in .env');
const pool = new pg.Pool({ connectionString: DATABASE_URL });
const q = async (sql, args) => (await pool.query(sql, args)).rows;
const app = express();
app.use(cors(), express.json());
const fail = (res, code, error) => res.status(code).json({ error });
const session = u => ({
  token: jwt.sign({ id: u.id }, JWT_SECRET, { expiresIn: '7d' }),
  user: { id: u.id, name: u.name, role: u.role }
});

app.post('/api/register', async (req, res) => {
  const { name, email, password } = req.body;
  if (!name?.trim() || !email?.includes('@') || !(password?.length >= 8))
    return fail(res, 400, 'Enter a name, a valid email and a password of 8+ characters');
  const hash = await bcrypt.hash(password, 10);
  // The first account becomes admin
  const [u] = await q(`INSERT INTO users(name,email,password_hash,role)
    VALUES($1,$2,$3, CASE WHEN EXISTS(SELECT 1 FROM users) THEN 'user' ELSE 'admin' END)
    ON CONFLICT (email) DO NOTHING RETURNING *`, [name.trim(), email.toLowerCase(), hash]);
  u ? res.json(session(u)) : fail(res, 409, 'Email already registered');
});

app.post('/api/login', async (req, res) => {
  const [u] = await q('SELECT * FROM users WHERE email=$1', [req.body.email?.toLowerCase()]);
  if (!u || !(await bcrypt.compare(req.body.password || '', u.password_hash)))
    return fail(res, 401, 'Wrong email or password');
  res.json(session(u));
});

// Everything below needs a valid token
app.use('/api', async (req, res, next) => {
  let id;
  try { id = jwt.verify(req.headers.authorization?.split(' ')[1], JWT_SECRET).id; }
  catch { return fail(res, 401, 'Please log in again'); }
  [req.user] = await q('SELECT id,name,role FROM users WHERE id=$1', [id]);
  req.user ? next() : fail(res, 401, 'Please log in again');
});

const canAccess = async (user, projectId) => user.role === 'admin' ||
  (await q('SELECT 1 FROM members WHERE project_id=$1 AND user_id=$2', [projectId, user.id])).length > 0;

app.param('pid', async (req, res, next, pid) =>
  (await canAccess(req.user, pid)) ? next() : fail(res, 403, 'No access to this project'));

app.get('/api/projects', async (req, res) => {
  res.json(await q(`SELECT * FROM projects p WHERE $2 OR EXISTS
    (SELECT 1 FROM members m WHERE m.project_id=p.id AND m.user_id=$1) ORDER BY id`,
    [req.user.id, req.user.role === 'admin']));
});

app.post('/api/projects', async (req, res) => {
  if (!req.body.name?.trim()) return fail(res, 400, 'Project name is required');
  const [p] = await q('INSERT INTO projects(name,owner_id) VALUES($1,$2) RETURNING *',
    [req.body.name.trim(), req.user.id]);
  await q('INSERT INTO members VALUES($1,$2)', [p.id, req.user.id]);
  res.json(p);
});

app.delete('/api/projects/:pid', async (req, res) => {
  const rows = await q('DELETE FROM projects WHERE id=$1 AND (owner_id=$2 OR $3) RETURNING id',
    [req.params.pid, req.user.id, req.user.role === 'admin']);
  rows.length ? res.json({ ok: true }) : fail(res, 403, 'Only the owner or an admin can delete');
});

app.get('/api/projects/:pid', async (req, res) => {
  const id = [req.params.pid];
  res.json({
    tasks: await q('SELECT *, due_date::text AS due_date FROM tasks WHERE project_id=$1 ORDER BY id', id),
    members: await q('SELECT u.id,u.name FROM members m JOIN users u ON u.id=m.user_id WHERE project_id=$1', id)
  });
});

app.post('/api/projects/:pid/members', async (req, res) => {
  const [u] = await q('SELECT id FROM users WHERE email=$1', [req.body.email?.toLowerCase()]);
  if (!u) return fail(res, 404, 'No user with that email. Ask them to register first');
  await q('INSERT INTO members VALUES($1,$2) ON CONFLICT DO NOTHING', [req.params.pid, u.id]);
  res.json({ ok: true });
});

app.post('/api/projects/:pid/tasks', async (req, res) => {
  const { title, assignee_id, due_date } = req.body;
  const { pid } = req.params;
  if (!title?.trim()) return fail(res, 400, 'Task title is required');
  if (assignee_id && !(await q('SELECT 1 FROM members WHERE project_id=$1 AND user_id=$2', [pid, assignee_id])).length)
    return fail(res, 400, 'Assignee must be a project member');
  const [t] = await q(`INSERT INTO tasks(project_id,title,assignee_id,due_date)
    VALUES($1,$2,$3,$4) RETURNING *`, [pid, title.trim(), assignee_id || null, due_date || null]);
  if (assignee_id) await q('INSERT INTO notifications(user_id,message) VALUES($1,$2)',
    [assignee_id, `${req.user.name} assigned you: ${t.title}`]);
  res.json(t);
});

app.patch('/api/projects/:pid/tasks/:id', async (req, res) => {
  if (!['todo', 'doing', 'done'].includes(req.body.status)) return fail(res, 400, 'Invalid status');
  await q('UPDATE tasks SET status=$1 WHERE id=$2 AND project_id=$3',
    [req.body.status, req.params.id, req.params.pid]);
  res.json({ ok: true });
});

app.delete('/api/projects/:pid/tasks/:id', async (req, res) => {
  await q('DELETE FROM tasks WHERE id=$1 AND project_id=$2', [req.params.id, req.params.pid]);
  res.json({ ok: true });
});

app.get('/api/notifications', async (req, res) => {
  const assigned = await q('SELECT message FROM notifications WHERE user_id=$1 AND NOT is_read', [req.user.id]);
  const due = await q(`SELECT title, due_date::text AS due FROM tasks
    WHERE assignee_id=$1 AND status<>'done' AND due_date <= CURRENT_DATE + 2`, [req.user.id]);
  res.json([...assigned.map(n => n.message), ...due.map(t => `Due ${t.due}: ${t.title}`)]);
});

app.post('/api/notifications/read', async (req, res) => {
  await q('UPDATE notifications SET is_read=true WHERE user_id=$1', [req.user.id]);
  res.json({ ok: true });
});

const adminOnly = (req, res, next) => req.user.role === 'admin' ? next() : fail(res, 403, 'Admins only');
app.get('/api/users', adminOnly, async (req, res) =>
  res.json(await q('SELECT id,name,email,role FROM users ORDER BY id')));
app.patch('/api/users/:id', adminOnly, async (req, res) => {
  if (!['admin', 'user'].includes(req.body.role) || Number(req.params.id) === req.user.id)
    return fail(res, 400, 'Invalid change (you cannot change your own role)');
  await q('UPDATE users SET role=$1 WHERE id=$2', [req.body.role, req.params.id]);
  res.json({ ok: true });
});

app.use((err, req, res, next) => { console.error(err); fail(res, 500, 'Server error'); });
app.listen(PORT, () => console.log(`API on http://localhost:${PORT}`));