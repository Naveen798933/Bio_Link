-- Python Mama — Initial Seed Data
-- Levels
INSERT INTO levels (level_number, title, min_xp) VALUES
  (1, 'Python Beginner', 0),
  (2, 'Code Explorer', 100),
  (3, 'Python Learner', 250),
  (4, 'Logic Builder', 500),
  (5, 'Python Coder', 1000),
  (6, 'Debugging Hero', 1750),
  (7, 'Coding Warrior', 2750),
  (8, 'Python Expert', 4000),
  (9, 'Python Champion', 6000),
  (10, 'Python Master', 10000)
ON CONFLICT (level_number) DO UPDATE SET title = EXCLUDED.title, min_xp = EXCLUDED.min_xp;

-- Starter Badges
INSERT INTO badges (id, title, description, rarity, criteria, sort_order) VALUES
  ('first_steps', 'First Steps', 'Complete your first Python lesson.', 'bronze', '{"type": "notes_completed", "count": 1}', 1),
  ('hello_python', 'Hello Python', 'Complete Day 03 — First Program: Hello World.', 'bronze', '{"type": "specific_day", "day": 3}', 2),
  ('quiz_rookie', 'Quiz Rookie', 'Complete your first Python quiz.', 'bronze', '{"type": "quizzes_completed", "count": 1}', 3),
  ('perfect_score', 'Perfect Score', 'Score 100% in an eligible quiz.', 'gold', '{"type": "perfect_quiz", "count": 1}', 4),
  ('coding_hero', 'Coding Hero', 'Successfully solve your first coding challenge.', 'silver', '{"type": "coding_solved", "count": 1}', 5),
  ('debugging_master', 'Debugging Master', 'Complete five debugging challenges.', 'silver', '{"type": "debugging_solved", "count": 5}', 6),
  ('daily_warrior', 'Daily Warrior', 'Complete seven daily Python challenges.', 'gold', '{"type": "daily_challenges", "count": 7}', 7),
  ('consistent_learner', 'Consistent Learner', 'Maintain a 7-day learning streak.', 'silver', '{"type": "streak", "days": 7}', 8),
  ('monthly_champion', 'Monthly Champion', 'Maintain a 30-day learning streak.', 'diamond', '{"type": "streak", "days": 30}', 9),
  ('comeback_hero', 'Comeback Hero', 'Complete a mistake-revision session after a low score.', 'silver', '{"type": "retry_improved", "count": 1}', 10),
  ('challenge_champion', 'Challenge Champion', 'Win an eligible friend challenge.', 'gold', '{"type": "friend_challenge_wins", "count": 1}', 11),
  ('mock_test_warrior', 'Mock Test Warrior', 'Complete a mock Python examination.', 'gold', '{"type": "mock_completed", "count": 1}', 12),
  ('python_champion', 'Python Champion', 'Reach 6,000 total XP.', 'diamond', '{"type": "total_xp", "amount": 6000}', 13),
  ('hundred_days_finisher', '100 Days Finisher', 'Complete all published 100 Days of Python curriculum requirements.', 'diamond', '{"type": "full_course", "days": 100}', 14)
ON CONFLICT (id) DO NOTHING;

-- Curriculum Topics: Only Day 01-07 initially published, Day 08 coming soon (visible), Day 09+ unpublished
INSERT INTO learning_topics (id, course_slug, day_number, title, slug, is_published) VALUES
  ('day-01', 'python', 1, 'Introduction to Python', 'introduction-to-python', TRUE),
  ('day-02', 'python', 2, 'Python Installation & VS Code Setup', 'python-installation-vs-code-setup', TRUE),
  ('day-03', 'python', 3, 'First Program: Hello World', 'first-program-hello-world', TRUE),
  ('day-04', 'python', 4, 'Variables', 'variables', TRUE),
  ('day-05', 'python', 5, 'Data Types', 'data-types', TRUE),
  ('day-06', 'python', 6, 'Type Conversion', 'type-conversion', TRUE),
  ('day-07', 'python', 7, 'Input & Output', 'input-and-output', TRUE),
  ('day-08', 'python', 8, 'Comments & Indentation', 'comments-and-indentation', TRUE),
  ('day-09', 'python', 9, 'Arithmetic Operators', 'arithmetic-operators', FALSE),
  ('day-10', 'python', 10, 'Comparison Operators', 'comparison-operators', FALSE)
ON CONFLICT (id) DO NOTHING;

-- Homepage Navigation Sections
INSERT INTO navigation_sections (id, title, subtitle, cta, route, icon, accent, sort_order, enabled, badge) VALUES
  ('python-notes', 'Python Notes', 'Learn Python from Zero to Advanced.', 'Explore Notes', '/notes', 'code', 'blue', 1, TRUE, 'Day 01–08'),
  ('python-quizzes', 'Python Quizzes', 'Learn, Practice, Code and Challenge Yourself.', 'Start Learning Challenge', '/quizzes', 'terminal', 'purple', 2, TRUE, 'Quiz & Code'),
  ('jobs-internships', 'Jobs & Internships', 'Discover Your Next Career Opportunity.', 'Explore Opportunities', '/careers', 'briefcase', 'yellow', 3, TRUE, 'Tech Careers')
ON CONFLICT (id) DO NOTHING;

-- Certificate Definitions
INSERT INTO certificate_definitions (id, title, category, description, rules_version, eligibility_rules, is_enabled) VALUES
  ('python-fundamentals', 'Python Fundamentals Completion', 'course', 'Successfully completed published Python Fundamentals lessons, topic quizzes, and mock evaluation.', 1, '{"minScorePercent": 70, "requiredDays": [1,2,3,4,5,6,7], "requireMockTest": true}', TRUE),
  ('python-quiz-achievement', 'Python Quiz Achievement', 'quiz', 'Demonstrated proficiency across randomized Python assessments.', 1, '{"minQuizzesCompleted": 5, "minAccuracy": 75}', TRUE),
  ('python-coding-achievement', 'Python Coding Challenge Achievement', 'coding', 'Solved official Python coding problems with verified test cases.', 1, '{"minCodingSolved": 5}', TRUE),
  ('python-mock-achievement', 'Python Mock Test Achievement', 'mock', 'Completed a comprehensive Python Mock Examination.', 1, '{"minMockScorePercent": 70}', TRUE)
ON CONFLICT (id) DO NOTHING;
