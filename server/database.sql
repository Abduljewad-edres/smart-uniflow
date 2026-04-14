-- ============================================
--   UniFlow Database Schema
--   Run this file in MySQL to set up the DB
-- ============================================

CREATE DATABASE IF NOT EXISTS uniflow_db;
USE uniflow_db;

-- -----------------------------------------------
-- 1. DEPARTMENTS
-- -----------------------------------------------
CREATE TABLE IF NOT EXISTS departments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    code VARCHAR(20) NOT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- -----------------------------------------------
-- 2. USERS (Admin, Teachers, Students)
-- -----------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    role ENUM('admin', 'teacher', 'student') NOT NULL,
    department_id INT DEFAULT NULL,
    roll_number VARCHAR(20),
    section VARCHAR(10),
    dob DATE,
    gender ENUM('Male', 'Female', 'Other'),
    contact_no VARCHAR(20),
    email VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
);

-- -----------------------------------------------
-- 3. COURSES
-- -----------------------------------------------
CREATE TABLE IF NOT EXISTS courses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_name VARCHAR(100) NOT NULL,
    course_code VARCHAR(20) UNIQUE NOT NULL,
    credits INT DEFAULT 3,
    department_id INT DEFAULT NULL,
    teacher_id INT DEFAULT NULL,
    section VARCHAR(10),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
    FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE SET NULL
);

-- -----------------------------------------------
-- 4. ENROLLMENTS
-- -----------------------------------------------
CREATE TABLE IF NOT EXISTS enrollments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    course_id INT NOT NULL,
    enrolled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    UNIQUE KEY unique_enrollment (student_id, course_id)
);

-- -----------------------------------------------
-- 5. ATTENDANCE
-- -----------------------------------------------
CREATE TABLE IF NOT EXISTS attendance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    course_id INT NOT NULL,
    date DATE NOT NULL,
    status ENUM('present', 'absent', 'late') DEFAULT 'present',
    marked_by INT,
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE KEY unique_attendance (student_id, course_id, date)
);

-- -----------------------------------------------
-- 6. GRADES
-- -----------------------------------------------
CREATE TABLE IF NOT EXISTS grades (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    course_id INT NOT NULL,
    grade VARCHAR(5),
    marks DECIMAL(5,2),
    remarks VARCHAR(255),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    UNIQUE KEY unique_grade (student_id, course_id)
);

-- -----------------------------------------------
-- 7. ASSIGNMENTS
-- -----------------------------------------------
CREATE TABLE IF NOT EXISTS assignments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(150) NOT NULL,
    description TEXT,
    course_id INT NOT NULL,
    teacher_id INT NOT NULL,
    due_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE
);

-- -----------------------------------------------
-- 8. SUBMISSIONS
-- -----------------------------------------------
CREATE TABLE IF NOT EXISTS submissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    assignment_id INT NOT NULL,
    student_id INT NOT NULL,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    status ENUM('submitted', 'late', 'missing') DEFAULT 'submitted',
    FOREIGN KEY (assignment_id) REFERENCES assignments(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE KEY unique_submission (assignment_id, student_id)
);

-- -----------------------------------------------
-- 9. ANNOUNCEMENTS  (audience: all | student | teacher)
-- -----------------------------------------------
CREATE TABLE IF NOT EXISTS announcements (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    content TEXT NOT NULL,
    audience ENUM('all', 'student', 'teacher') DEFAULT 'all',
    posted_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (posted_by) REFERENCES users(id) ON DELETE SET NULL
);

-- -----------------------------------------------
-- 10. FINANCIAL RECORDS
-- -----------------------------------------------
CREATE TABLE IF NOT EXISTS financial_records (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    type ENUM('fee', 'fine', 'scholarship') DEFAULT 'fee',
    description VARCHAR(255),
    status ENUM('paid', 'pending', 'overdue') DEFAULT 'pending',
    due_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
);

-- -----------------------------------------------
-- SEED: Departments
-- -----------------------------------------------
INSERT IGNORE INTO departments (name, code) VALUES
('Computer Science',        'CS'),
('Business Administration', 'BA'),
('Electrical Engineering',  'EE'),
('Mathematics',             'MATH'),
('Physics',                 'PHY');

-- -----------------------------------------------
-- SEED: Default users
-- -----------------------------------------------
INSERT IGNORE INTO users (username, password, full_name, role) VALUES
('admin',   '123', 'Administrator', 'admin');

INSERT IGNORE INTO users (username, password, full_name, role, department_id) VALUES
('teacher', '123', 'Prof. Mark',    'teacher', 1),
('student', '123', 'Richi Hassan',  'student', 1);

UPDATE users SET roll_number = 'CS-001', section = 'A' WHERE username = 'student';

-- -----------------------------------------------
-- SEED: Courses per department (5-6 each)
-- -----------------------------------------------
INSERT IGNORE INTO courses (course_name, course_code, credits, department_id, section) VALUES
-- CS
('Programming Fundamentals',  'CS101', 3, 1, 'A'),
('Data Structures',           'CS102', 3, 1, 'A'),
('Database Systems',          'CS103', 3, 1, 'A'),
('Operating Systems',         'CS104', 3, 1, 'B'),
('Computer Networks',         'CS105', 3, 1, 'B'),
('Software Engineering',      'CS106', 3, 1, 'B'),
-- BA
('Principles of Management',  'BA101', 3, 2, 'A'),
('Business Communication',    'BA102', 3, 2, 'A'),
('Financial Accounting',      'BA103', 3, 2, 'A'),
('Marketing Management',      'BA104', 3, 2, 'B'),
('Human Resource Management', 'BA105', 3, 2, 'B'),
-- EE
('Circuit Analysis',          'EE101', 3, 3, 'A'),
('Digital Electronics',       'EE102', 3, 3, 'A'),
('Signals & Systems',         'EE103', 3, 3, 'A'),
('Power Systems',             'EE104', 3, 3, 'B'),
('Control Systems',           'EE105', 3, 3, 'B'),
-- MATH
('Calculus I',                'MATH101', 3, 4, 'A'),
('Linear Algebra',            'MATH102', 3, 4, 'A'),
('Discrete Mathematics',      'MATH103', 3, 4, 'A'),
('Probability & Statistics',  'MATH104', 3, 4, 'B'),
('Numerical Methods',         'MATH105', 3, 4, 'B'),
-- PHY
('Mechanics',                 'PHY101', 3, 5, 'A'),
('Thermodynamics',            'PHY102', 3, 5, 'A'),
('Electromagnetism',          'PHY103', 3, 5, 'A'),
('Quantum Physics',           'PHY104', 3, 5, 'B'),
('Optics',                    'PHY105', 3, 5, 'B');

-- -----------------------------------------------
-- SEED: Announcements
-- -----------------------------------------------
INSERT IGNORE INTO announcements (title, content, audience, posted_by) VALUES
('Welcome to UniFlow',       'The new semester has started. Check your schedules.',         'all',     1),
('Exam Schedule Released',   'Mid-term exams begin on the 15th. Check the portal.',         'student', 1),
('Faculty Meeting',          'All teachers must attend the faculty meeting on Friday 3pm.', 'teacher', 1);

-- -----------------------------------------------
-- STUDENT REPORTS (messages to admin)
-- -----------------------------------------------
CREATE TABLE IF NOT EXISTS student_reports (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT,
    student_name VARCHAR(100),
    roll_number VARCHAR(50),
    category VARCHAR(80) DEFAULT 'General',
    subject VARCHAR(150) NOT NULL,
    message TEXT NOT NULL,
    status ENUM('unread', 'read') DEFAULT 'unread',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
