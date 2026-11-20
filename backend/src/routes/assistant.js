const express = require("express");
const Task = require("../models/Task");
const { authenticate } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate);

const departments = ["BCA", "BSc", "MCA"];
const words = (value) => String(value || "").toLowerCase().match(/[a-z0-9]+/g) || [];
const stopWords = new Set(["what", "when", "where", "which", "who", "how", "can", "could", "would", "should", "please", "tell", "show", "find", "my", "me", "the", "a", "an", "is", "are", "for", "to", "in", "on", "of", "and", "i", "we", "our", "do", "does", "about", "with", "from", "this", "that"]);
const taskText = (task) => `${task.title} ${task.description || ""}`.toLowerCase();
const dueDate = (task) => task.dueDate ? new Date(task.dueDate) : null;

router.post("/chat", async (req, res, next) => {
  try {
    const question = String(req.body.question || "").trim().slice(0, 1000);
    if (!question) return res.status(400).json({ message: "Type a question for the JSS assistant." });

    const requestedDepartment = req.user.role === "admin" ? String(req.body.department || req.user.department) : req.user.department;
    if (!departments.includes(requestedDepartment) || (req.user.role !== "admin" && requestedDepartment !== req.user.department)) {
      return res.status(403).json({ message: "You can only ask about your own department." });
    }

    const filter = { department: requestedDepartment };
    if (!["admin", "hod"].includes(req.user.role)) filter.$or = [{ createdBy: req.user._id }, { assignees: req.user._id }];
    const tasks = await Task.find(filter).select("title description status priority dueDate department").sort({ dueDate: 1, updatedAt: -1 }).limit(250).lean();
    const q = question.toLowerCase();
    const now = new Date();
    const pending = tasks.filter((task) => task.status !== "Done");
    const overdue = pending.filter((task) => dueDate(task) && dueDate(task) < now);
    const upcoming = pending.filter((task) => dueDate(task) && dueDate(task) >= now).slice(0, 8);
    const keywords = [...new Set(words(question).filter((word) => word.length > 2 && !stopWords.has(word)))];

    if (/grievance|complaint|appeal|formal request/.test(q)) {
      return res.json({ answer: `Here is a draft you can edit before submitting:\n\nSubject: Request for assistance\n\nRespected Sir/Madam,\n\nI am ${req.user.name}, a ${req.user.role} in ${requestedDepartment}. I am writing to request assistance regarding: [describe the issue clearly].\n\nWhat happened: [add dates and relevant details]\nWhat I have already tried: [steps taken]\nWhat outcome I am requesting: [your request]\n\nThank you for your time.\n\nRegards,\n${req.user.name}\n${requestedDepartment}`, source: "draft template", suggestions: ["Show my overdue tasks", "What is due next?"] });
    }

    if (/exam|examination|announcement|notice|lab|laboratory|classroom|room|resource|timetable|schedule/.test(q)) {
      return res.json({ answer: "I can help with tasks and their deadlines from JSS Workplace. Official exam schedules, notices, and room or lab availability are not connected to this app yet, so I can’t confirm those details. Please check the official university source or ask your department administrator.", source: "capability notice", suggestions: ["What is due next?", "Summarize my tasks"] });
    }

    let matches = [];
    if (/overdue|late|past due/.test(q)) matches = overdue;
    else if (/due|deadline|upcoming|tomorrow|next/.test(q)) matches = upcoming;
    else if (/summary|summarize|overview|all my tasks|my tasks|show my tasks/.test(q)) matches = tasks;
    else if (keywords.length) matches = tasks.filter((task) => keywords.some((word) => taskText(task).includes(word)));

    if (matches.length) {
      const list = matches.slice(0, 8).map((task) => {
        const due = dueDate(task);
        const dueLabel = due ? ` · due ${due.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : " · no due date";
        return `• ${task.title} — ${task.status}${dueLabel}`;
      });
      const lead = /overdue|late|past due/.test(q)
        ? `I found ${matches.length} overdue task${matches.length === 1 ? "" : "s"}:`
        : /due|deadline|upcoming|tomorrow|next/.test(q)
          ? `Here are your upcoming dated tasks (${matches.length} found):`
          : `Here are the matching tasks (${matches.length} found):`;
      return res.json({ answer: `${lead}\n${list.join("\n")}${matches.length > 8 ? "\nShowing the first 8." : ""}`, source: "your JSS Workplace task board", suggestions: ["Show overdue tasks", "Draft a grievance"] });
    }

    if (/task|work|assignment|deadline|due|overdue|summary|summarize/.test(q)) {
      return res.json({ answer: tasks.length ? `I couldn’t find a matching task in your ${requestedDepartment} workspace. Try a word from the task title, or ask “Summarize my tasks.”` : `There are no tasks visible to you in the ${requestedDepartment} workspace yet.`, source: "your JSS Workplace task board", suggestions: ["Summarize my tasks", "What is due next?"] });
    }

    return res.json({ answer: `Hi ${req.user.name.split(" ")[0]}! I can summarize your visible tasks, find upcoming or overdue deadlines, and draft a grievance for you to edit. Right now I use JSS Workplace task data only; official notices, exam schedules, and room availability have not been connected.`, source: "JSS Workplace assistant", suggestions: ["Summarize my tasks", "What is due next?", "Draft a grievance"] });
  } catch (error) { next(error); }
});

module.exports = router;
