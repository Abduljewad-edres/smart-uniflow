import express from 'express';
import mysql from 'mysql2';
import cors from 'cors';

const app = express();
app.use(cors());
app.use(express.json());

const db = mysql.createConnection({
    host: "localhost", user: "root", password: "", database: "uniflow_db"
});
db.connect(err => {
    if (err) { console.error("❌ DB connection failed:", err.stack); return; }
    console.log("✅ Connected to MySQL!");
});
const query = (sql, params = []) =>
    new Promise((resolve, reject) =>
        db.query(sql, params, (err, result) => err ? reject(err) : resolve(result))
    );

// ── AUTH ──────────────────────────────────────────────────────────────────────
app.post('/login', async (req, res) => {
    const { username, password } = req.body;
    try {
        const rows = await query(
            `SELECT u.id, u.username, u.full_name, u.role, u.roll_number, u.section,
                    u.email, u.contact_no, u.department_id, d.name AS department_name
             FROM users u LEFT JOIN departments d ON u.department_id = d.id
             WHERE u.username = ? AND u.password = ?`,
            [username, password]
        );
        if (!rows.length) return res.status(401).json({ success: false, message: "Invalid credentials" });
        res.json({ success: true, user: rows[0] });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

// ── DEPARTMENTS ───────────────────────────────────────────────────────────────
app.get('/departments', async (req, res) => {
    try { res.json(await query("SELECT * FROM departments ORDER BY name")); }
    catch (err) { res.status(500).json({ error: err.message }); }
});
app.post('/departments', async (req, res) => {
    const { name, code } = req.body;
    if (!name || !code) return res.status(400).json({ error: "name and code required" });
    try {
        await query("INSERT INTO departments (name, code) VALUES (?,?)", [name, code]);
        res.json({ message: "Department created!" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.delete('/departments/:id', async (req, res) => {
    try {
        await query("DELETE FROM departments WHERE id=?", [req.params.id]);
        res.json({ message: "Department deleted." });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── ADMIN STATS ───────────────────────────────────────────────────────────────
app.get('/admin/stats', async (req, res) => {
    try {
        const [{ students }]    = await query("SELECT COUNT(*) AS students FROM users WHERE role='student'");
        const [{ teachers }]    = await query("SELECT COUNT(*) AS teachers FROM users WHERE role='teacher'");
        const [{ courses }]     = await query("SELECT COUNT(*) AS courses FROM courses");
        const [{ invoices }]    = await query("SELECT COALESCE(SUM(amount),0) AS invoices FROM financial_records WHERE status='pending'");

        // departments — safe fallback if table missing
        let departments = 0, deptChart = [], sectionChart = [];
        try {
            const [{ cnt }] = await query("SELECT COUNT(*) AS cnt FROM departments");
            departments = cnt;
            deptChart = await query(
                `SELECT d.name AS label, COUNT(u.id) AS count
                 FROM departments d
                 LEFT JOIN users u ON u.department_id = d.id AND u.role = 'student'
                 GROUP BY d.id, d.name ORDER BY d.name`
            );
        // eslint-disable-next-line no-unused-vars
        } catch(_) { /* empty */ }

        try {
            sectionChart = await query(
                `SELECT COALESCE(NULLIF(section,''), 'None') AS label, COUNT(*) AS count
                 FROM users WHERE role = 'student'
                 GROUP BY section ORDER BY section`
            );
        // eslint-disable-next-line no-unused-vars
        } catch(_) { /* empty */ }

        res.json({
            students: Number(students),
            teachers: Number(teachers),
            courses:  Number(courses),
            departments: Number(departments),
            invoices: Number(invoices),
            deptChart,
            sectionChart
        });
    } catch (err) {
        console.error('Stats error:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ── ADMIN STUDENTS ────────────────────────────────────────────────────────────
app.get('/admin/students', async (req, res) => {
    try {
        const rows = await query(
            `SELECT u.id, u.username, u.full_name, u.roll_number, u.section,
                    u.gender, u.contact_no, u.email, u.created_at,
                    d.name AS department_name, d.id AS department_id
             FROM users u LEFT JOIN departments d ON u.department_id = d.id
             WHERE u.role='student' ORDER BY d.name, u.section, u.full_name`
        );
        res.json(rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/admin/add-student', async (req, res) => {
    const { username, full_name, password, roll_number, section, department_id, gender, contact_no, email } = req.body;
    if (!full_name || !roll_number) return res.status(400).json({ error: "full_name and roll_number required" });
    try {
        await query(
            "INSERT INTO users (username,password,full_name,role,department_id,roll_number,section,gender,contact_no,email) VALUES (?,?,?,'student',?,?,?,?,?,?)",
            [username || roll_number, password || '123', full_name, department_id || null, roll_number, section || null, gender || null, contact_no || null, email || null]
        );
        res.json({ message: "Student added!" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/admin/students/:id', async (req, res) => {
    try { await query("DELETE FROM users WHERE id=? AND role='student'", [req.params.id]); res.json({ message: "Deleted." }); }
    catch (err) { res.status(500).json({ error: err.message }); }
});

// ── ADMIN TEACHERS ────────────────────────────────────────────────────────────
app.get('/admin/teachers', async (req, res) => {
    try {
        const rows = await query(
            `SELECT u.id, u.username, u.full_name, u.email, u.contact_no, u.created_at, d.name AS department_name
             FROM users u LEFT JOIN departments d ON u.department_id = d.id
             WHERE u.role='teacher' ORDER BY u.full_name`
        );
        res.json(rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.post('/admin/add-teacher', async (req, res) => {
    const { username, full_name, password, email, contact_no, department_id } = req.body;
    if (!full_name || !username) return res.status(400).json({ error: "username and full_name required" });
    try {
        await query("INSERT INTO users (username,password,full_name,role,department_id,email,contact_no) VALUES (?,?,?,'teacher',?,?,?)",
            [username, password || '123', full_name, department_id || null, email || null, contact_no || null]);
        res.json({ message: "Teacher added!" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.delete('/admin/teachers/:id', async (req, res) => {
    try { await query("DELETE FROM users WHERE id=? AND role='teacher'", [req.params.id]); res.json({ message: "Deleted." }); }
    catch (err) { res.status(500).json({ error: err.message }); }
});

// ── ADMIN COURSES ─────────────────────────────────────────────────────────────
app.get('/admin/courses', async (req, res) => {
    try {
        const rows = await query(
            `SELECT c.id, c.course_name, c.course_code, c.credits, c.section,
                    d.name AS department_name, u.full_name AS teacher_name
             FROM courses c
             LEFT JOIN departments d ON c.department_id = d.id
             LEFT JOIN users u ON c.teacher_id = u.id
             ORDER BY d.name, c.course_name`
        );
        res.json(rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.post('/admin/add-course', async (req, res) => {
    const { course_name, course_code, credits, teacher_id, section, department_id } = req.body;
    if (!course_name || !course_code) return res.status(400).json({ error: "course_name and course_code required" });
    try {
        await query("INSERT INTO courses (course_name,course_code,credits,department_id,teacher_id,section) VALUES (?,?,?,?,?,?)",
            [course_name, course_code, credits || 3, department_id || null, teacher_id || null, section || null]);
        res.json({ message: "Course created!" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.put('/admin/courses/:id', async (req, res) => {
    const { teacher_id, course_name, section, department_id } = req.body;
    try {
        await query("UPDATE courses SET teacher_id=?,course_name=?,section=?,department_id=? WHERE id=?",
            [teacher_id, course_name, section, department_id, req.params.id]);
        res.json({ message: "Updated." });
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.delete('/admin/courses/:id', async (req, res) => {
    try { await query("DELETE FROM courses WHERE id=?", [req.params.id]); res.json({ message: "Deleted." }); }
    catch (err) { res.status(500).json({ error: err.message }); }
});

// ── ADMIN GRADES ──────────────────────────────────────────────────────────────
app.get('/admin/grades', async (req, res) => {
    try {
        res.json(await query(
            `SELECT g.id, u.full_name, u.roll_number, c.course_name, g.grade, g.marks, g.remarks
             FROM grades g JOIN users u ON g.student_id=u.id JOIN courses c ON g.course_id=c.id ORDER BY u.full_name`
        ));
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.post('/admin/grades', async (req, res) => {
    const { student_id, course_id, grade, marks, remarks } = req.body;
    try {
        await query(
            `INSERT INTO grades (student_id,course_id,grade,marks,remarks) VALUES (?,?,?,?,?)
             ON DUPLICATE KEY UPDATE grade=VALUES(grade),marks=VALUES(marks),remarks=VALUES(remarks)`,
            [student_id, course_id, grade, marks, remarks]
        );
        res.json({ message: "Grade saved." });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── ADMIN FINANCIAL ───────────────────────────────────────────────────────────
app.get('/admin/financial', async (req, res) => {
    try {
        res.json(await query(
            `SELECT f.id, u.full_name, u.roll_number, f.amount, f.type, f.description, f.status, f.due_date, f.created_at
             FROM financial_records f JOIN users u ON f.student_id=u.id ORDER BY f.created_at DESC`
        ));
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.post('/admin/financial', async (req, res) => {
    const { student_id, amount, type, description, status, due_date } = req.body;
    try {
        await query("INSERT INTO financial_records (student_id,amount,type,description,status,due_date) VALUES (?,?,?,?,?,?)",
            [student_id, amount, type || 'fee', description, status || 'pending', due_date || null]);
        res.json({ message: "Record added." });
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.put('/admin/financial/:id', async (req, res) => {
    try { await query("UPDATE financial_records SET status=? WHERE id=?", [req.body.status, req.params.id]); res.json({ message: "Updated." }); }
    catch (err) { res.status(500).json({ error: err.message }); }
});

// ── NOTICES (audience-aware) ──────────────────────────────────────────────────
// GET /notices?audience=student|teacher|all  (no param = all)
app.get('/notices', async (req, res) => {
    const { audience } = req.query;
    try {
        let sql = "SELECT * FROM announcements";
        const params = [];
        if (audience && audience !== 'all') {
            sql += " WHERE audience='all' OR audience=?";
            params.push(audience);
        }
        sql += " ORDER BY created_at DESC";
        res.json(await query(sql, params));
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.post('/notices', async (req, res) => {
    const { title, content, audience, posted_by } = req.body;
    if (!title || !content) return res.status(400).json({ error: "title and content required" });
    try {
        await query("INSERT INTO announcements (title,content,audience,posted_by) VALUES (?,?,?,?)",
            [title, content, audience || 'all', posted_by || null]);
        res.json({ message: "Notice posted!" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.delete('/notices/:id', async (req, res) => {
    try { await query("DELETE FROM announcements WHERE id=?", [req.params.id]); res.json({ message: "Deleted." }); }
    catch (err) { res.status(500).json({ error: err.message }); }
});

// ── STUDENT REGISTER ──────────────────────────────────────────────────────────
app.post('/student/register', async (req, res) => {
    const { username, full_name, password, roll_number, section, department_id, email, contact_no } = req.body;
    if (!full_name || !username || !password || !roll_number)
        return res.status(400).json({ error: "full_name, username, password and roll_number required" });
    try {
        await query(
            "INSERT INTO users (username,password,full_name,role,department_id,roll_number,section,email,contact_no) VALUES (?,?,?,'student',?,?,?,?,?)",
            [username, password, full_name, department_id || null, roll_number, section || null, email || null, contact_no || null]
        );
        res.json({ message: "Registered successfully!" });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: "Username already exists." });
        res.status(500).json({ error: err.message });
    }
});

// ── STUDENT ENROLLMENT ────────────────────────────────────────────────────────
app.get('/student/available-courses/:id', async (req, res) => {
    try {
        res.json(await query(
            `SELECT c.id, c.course_name, c.course_code, c.credits, c.section,
                    d.name AS department_name, u.full_name AS teacher_name
             FROM courses c
             LEFT JOIN departments d ON c.department_id=d.id
             LEFT JOIN users u ON c.teacher_id=u.id
             WHERE c.id NOT IN (SELECT course_id FROM enrollments WHERE student_id=?)
               AND c.department_id = (SELECT department_id FROM users WHERE id=?)
             ORDER BY c.course_name`,
            [req.params.id, req.params.id]
        ));
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.get('/student/enrolled-courses/:id', async (req, res) => {
    try {
        res.json(await query(
            `SELECT c.id, c.course_name, c.course_code, c.credits, c.section,
                    d.name AS department_name, u.full_name AS teacher_name
             FROM enrollments e
             JOIN courses c ON e.course_id=c.id
             LEFT JOIN departments d ON c.department_id=d.id
             LEFT JOIN users u ON c.teacher_id=u.id
             WHERE e.student_id=? ORDER BY c.course_name`,
            [req.params.id]
        ));
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.post('/student/enroll', async (req, res) => {
    const { student_id, course_id } = req.body;
    try {
        await query("INSERT IGNORE INTO enrollments (student_id,course_id) VALUES (?,?)", [student_id, course_id]);
        res.json({ message: "Enrolled!" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.delete('/student/unenroll', async (req, res) => {
    const { student_id, course_id } = req.body;
    try {
        await query("DELETE FROM enrollments WHERE student_id=? AND course_id=?", [student_id, course_id]);
        res.json({ message: "Dropped." });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── STUDENT DATA ──────────────────────────────────────────────────────────────
app.get('/student/performance/:id', async (req, res) => {
    try {
        res.json(await query(
            `SELECT c.course_name, c.course_code, g.grade, g.marks, g.remarks
             FROM grades g JOIN courses c ON g.course_id=c.id WHERE g.student_id=?`,
            [req.params.id]
        ));
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.get('/student/attendance/:id', async (req, res) => {
    try {
        res.json(await query(
            `SELECT c.course_name, COUNT(*) AS total,
                    SUM(a.status='present') AS present,
                    ROUND(SUM(a.status='present')/COUNT(*)*100,1) AS percentage
             FROM attendance a JOIN courses c ON a.course_id=c.id
             WHERE a.student_id=? GROUP BY c.id`,
            [req.params.id]
        ));
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.get('/student/assignments/:id', async (req, res) => {
    try {
        // Only show assignments for courses the student is enrolled in
        res.json(await query(
            `SELECT a.id, a.title, a.description, a.due_date, c.course_name,
                    (SELECT COUNT(*) FROM submissions s WHERE s.assignment_id=a.id AND s.student_id=?) AS submitted
             FROM assignments a
             JOIN courses c ON a.course_id = c.id
             JOIN enrollments e ON e.course_id = c.id AND e.student_id = ?
             ORDER BY a.due_date ASC`,
            [req.params.id, req.params.id]
        ));
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.post('/student/submit-assignment', async (req, res) => {
    const { assignment_id, student_id } = req.body;
    try {
        await query("INSERT IGNORE INTO submissions (assignment_id,student_id) VALUES (?,?)", [assignment_id, student_id]);
        res.json({ message: "Submitted!" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.get('/student/financial/:id', async (req, res) => {
    try {
        res.json(await query("SELECT * FROM financial_records WHERE student_id=? ORDER BY created_at DESC", [req.params.id]));
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── TEACHER ROUTES ────────────────────────────────────────────────────────────
app.get('/teacher/courses/:id', async (req, res) => {
    try {
        res.json(await query(
            `SELECT c.id, c.course_name, c.course_code, c.credits, c.section, d.name AS department_name
             FROM courses c LEFT JOIN departments d ON c.department_id=d.id WHERE c.teacher_id=?`,
            [req.params.id]
        ));
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.get('/teacher/students/:courseId', async (req, res) => {
    try {
        // Return students enrolled in this specific course, with their section
        const rows = await query(
            `SELECT u.id, u.full_name, u.roll_number, u.section
             FROM enrollments e
             JOIN users u ON e.student_id = u.id
             WHERE e.course_id = ?
             ORDER BY u.section, u.full_name`,
            [req.params.courseId]
        );
        res.json(rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.post('/teacher/attendance', async (req, res) => {
    const { records, course_id, date, marked_by } = req.body;
    if (!records || !course_id || !date) return res.status(400).json({ error: "records, course_id, date required" });
    try {
        for (const r of records) {
            await query(
                `INSERT INTO attendance (student_id,course_id,date,status,marked_by) VALUES (?,?,?,?,?)
                 ON DUPLICATE KEY UPDATE status=VALUES(status)`,
                [r.student_id, course_id, date, r.status || 'present', marked_by || null]
            );
        }
        res.json({ message: "Attendance saved!" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.get('/teacher/attendance-summary/:courseId', async (req, res) => {
    try {
        res.json(await query(
            `SELECT u.full_name, u.roll_number, COUNT(a.id) AS total,
                    SUM(a.status='present') AS present,
                    ROUND(SUM(a.status='present')/COUNT(a.id)*100,1) AS percentage
             FROM attendance a JOIN users u ON a.student_id=u.id
             WHERE a.course_id=? GROUP BY u.id`,
            [req.params.courseId]
        ));
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.post('/teacher/grades', async (req, res) => {
    const { student_id, course_id, grade, marks, remarks } = req.body;
    try {
        await query(
            `INSERT INTO grades (student_id,course_id,grade,marks,remarks) VALUES (?,?,?,?,?)
             ON DUPLICATE KEY UPDATE grade=VALUES(grade),marks=VALUES(marks),remarks=VALUES(remarks)`,
            [student_id, course_id, grade, marks, remarks]
        );
        res.json({ message: "Grade saved!" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.get('/teacher/grades/:courseId', async (req, res) => {
    try {
        res.json(await query(
            `SELECT u.full_name, u.roll_number, g.grade, g.marks, g.remarks
             FROM grades g JOIN users u ON g.student_id=u.id WHERE g.course_id=? ORDER BY u.full_name`,
            [req.params.courseId]
        ));
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.post('/teacher/assignments', async (req, res) => {
    const { title, description, course_id, teacher_id, due_date } = req.body;
    if (!title || !course_id || !teacher_id) return res.status(400).json({ error: "title, course_id, teacher_id required" });
    try {
        await query("INSERT INTO assignments (title,description,course_id,teacher_id,due_date) VALUES (?,?,?,?,?)",
            [title, description, course_id, teacher_id, due_date || null]);
        res.json({ message: "Assignment created!" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.get('/teacher/assignments/:courseId', async (req, res) => {
    try {
        res.json(await query(
            `SELECT a.id, a.title, a.description, a.due_date,
                    (SELECT COUNT(*) FROM submissions s WHERE s.assignment_id=a.id) AS submission_count
             FROM assignments a WHERE a.course_id=? ORDER BY a.due_date ASC`,
            [req.params.courseId]
        ));
    } catch (err) { res.status(500).json({ error: err.message }); }
});
app.get('/teacher/stats/:id', async (req, res) => {
    try {
        const [{ courses }] = await query("SELECT COUNT(*) AS courses FROM courses WHERE teacher_id=?", [req.params.id]);
        const today = new Date().toISOString().split('T')[0];
        const [{ present }] = await query(
            `SELECT COUNT(*) AS present FROM attendance a JOIN courses c ON a.course_id=c.id
             WHERE c.teacher_id=? AND a.date=? AND a.status='present'`, [req.params.id, today]);
        const [{ total }] = await query(
            `SELECT COUNT(*) AS total FROM attendance a JOIN courses c ON a.course_id=c.id
             WHERE c.teacher_id=? AND a.date=?`, [req.params.id, today]);
        const [{ assignments }] = await query("SELECT COUNT(*) AS assignments FROM assignments WHERE teacher_id=?", [req.params.id]);
        const [{ submissions }] = await query(
            `SELECT COUNT(*) AS submissions FROM submissions s JOIN assignments a ON s.assignment_id=a.id WHERE a.teacher_id=?`, [req.params.id]);
        res.json({
            courses,
            attendancePct: total > 0 ? Math.round(present / total * 100) : 0,
            submissionPct: assignments > 0 ? Math.round(submissions / assignments * 100) : 0
        });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── SYSTEM SETTINGS ───────────────────────────────────────────────────────────
app.get('/admin/settings', async (req, res) => {
    try { res.json(await query("SELECT * FROM system_settings ORDER BY id")); }
    catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/admin/settings/:key', async (req, res) => {
    const { value } = req.body;
    try {
        await query("UPDATE system_settings SET setting_value=? WHERE setting_key=?", [value ? 1 : 0, req.params.key]);
        res.json({ message: "Setting updated." });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Public endpoint — any page can check a setting before allowing an action
app.get('/settings/:key', async (req, res) => {
    try {
        const rows = await query("SELECT setting_value FROM system_settings WHERE setting_key=?", [req.params.key]);
        if (!rows.length) return res.json({ enabled: true }); // default allow if not found
        res.json({ enabled: rows[0].setting_value === 1 });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── STUDENT REPORTS ──────────────────────────────────────────────────────────
// Requires: CREATE TABLE student_reports (
//   id INT AUTO_INCREMENT PRIMARY KEY,
//   student_id INT NOT NULL, student_name VARCHAR(100), roll_number VARCHAR(50),
//   category VARCHAR(80), subject VARCHAR(150), message TEXT,
//   status ENUM('unread','read') DEFAULT 'unread',
//   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
// );
app.post('/student/report', async (req, res) => {
    const { student_id, student_name, roll_number, category, subject, message } = req.body;
    if (!subject || !message) return res.status(400).json({ error: "Subject and message are required." });
    try {
        await query(
            "INSERT INTO student_reports (student_id, student_name, roll_number, category, subject, message) VALUES (?,?,?,?,?,?)",
            [student_id, student_name || null, roll_number || null, category || 'General', subject, message]
        );
        res.json({ message: "Report submitted successfully!" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/admin/reports', async (req, res) => {
    try {
        res.json(await query("SELECT * FROM student_reports ORDER BY created_at DESC"));
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/admin/reports/:id/read', async (req, res) => {
    try {
        await query("UPDATE student_reports SET status='read' WHERE id=?", [req.params.id]);
        res.json({ message: "Marked as read." });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/admin/reports/:id', async (req, res) => {
    try {
        await query("DELETE FROM student_reports WHERE id=?", [req.params.id]);
        res.json({ message: "Deleted." });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.listen(5000, () => console.log("🚀 UniFlow server on http://localhost:5000"));

