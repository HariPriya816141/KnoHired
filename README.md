<div align="center">

# 🧠 KnoHired

### AI-Powered Learning & Interview Preparation Platform

Capture • Learn • Practice • Get Hired

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)]()
[![Node.js](https://img.shields.io/badge/Node.js-Express-339933?logo=node.js&logoColor=white)]()
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)]()
[![Gemini](https://img.shields.io/badge/Google-Gemini%20API-4285F4?logo=google&logoColor=white)]()

🌐 **Live Demo:** https://kno-hired.vercel.app

🎥 **Project Walkthrough:** https://www.loom.com/share/54d12b08d8674f39a25c2080a5c535d2

</div>

---

# 📖 Overview

KnoHired is an AI-powered personal learning workspace designed for software engineers and students preparing for technical interviews.

Instead of maintaining notes across multiple platforms, KnoHired allows users to capture technical concepts, organize them into a searchable knowledge vault, generate AI-powered explanations using Google Gemini, practice interview questions, and monitor learning progress—all within a single application.

The goal is to make technical learning structured, interactive, and interview-focused.

---

# 💡 Why I Built This

While preparing for software engineering interviews, I realized my notes, interview questions, AI explanations, and learning progress were scattered across multiple tools.

I built **KnoHired** to bring everything together into one centralized platform where users can:

- Capture technical concepts
- Learn with AI assistance
- Practice interviews
- Track progress
- Build a personal knowledge base

---

# ✨ Key Features

## 📚 Knowledge Capture

Store technical concepts with:

- Title
- Category
- Difficulty
- Notes
- Tags

---

## 🗂 Knowledge Vault

Browse, edit and manage all saved knowledge cards in one place.

---

## 🤖 AI Coach

Powered by Google Gemini API.

Generate:

- Explanations
- Summaries
- Interview preparation
- Revision notes

---

## 🎤 Interview Arena

Generate AI-powered interview questions based on selected topics and difficulty levels.

---

## 📈 Learning Journey

Track:

- Knowledge captured
- AI coaching sessions
- Interview practice sessions
- Learning activity

---

## 🔐 Authentication

Secure JWT-based authentication with protected routes.

---

# 🖼 Application Screenshots

## 🏠 Dashboard

![Dashboard](screenshots/dashboard.png)

The dashboard provides a centralized overview of learning progress, quick actions, statistics, and recently captured knowledge.

---

## ➕ Capture Knowledge

![Capture Knowledge](screenshots/capture-knowledge.png)

Capture technical concepts with categories, difficulty levels, notes, and custom tags.

---

## 📚 Knowledge Vault

![Knowledge Vault](screenshots/knowledge-vault.png)

Manage all saved knowledge cards with edit and delete functionality.

---

## 🤖 AI Coach

![AI Coach](screenshots/ai-coach.png)

Generate AI-powered explanations and learning material using Google Gemini.

---

## 📝 AI Generated Response

![AI Explanation](screenshots/ai-explanation.png)

Receive structured explanations that simplify technical concepts and support interview preparation.

---

## 🎯 Interview Arena

![Interview Arena](screenshots/interview-arena.png)

Practice AI-generated interview questions across different topics and difficulty levels.

---

## 📊 Learning Journey

![Learning Journey](screenshots/learning-journey.png)

Monitor learning statistics and recent activity from one dashboard.

---

# 🛠 Tech Stack

## Frontend

- React.js
- React Router
- Bootstrap
- Axios
- CSS

## Backend

- Node.js
- Express.js
- MongoDB Atlas
- Mongoose

## AI Integration

- Google Gemini API

## Authentication

- JWT
- Protected Routes

---

# 📁 Project Structure

```
KnoHired
│
├── client
│   ├── components
│   ├── pages
│   ├── routes
│   ├── hooks
│   └── screenshots
│
├── server
│   ├── controllers
│   ├── models
│   ├── routes
│   ├── middleware
│   └── config
│
└── README.md
```

---

# ⚙️ Installation

Clone the repository

```bash
git clone https://github.com/HariPriya816141/KnoHired.git
```

Install frontend

```bash
cd client
npm install
npm run dev
```

Install backend

```bash
cd server
npm install
npm run dev
```

---

# 🔑 Environment Variables

Create a `.env` file inside the **server** folder.

```env
PORT=5000

MONGO_URI=YOUR_MONGODB_URI

JWT_SECRET=YOUR_SECRET_KEY

GEMINI_API_KEY=YOUR_GEMINI_API_KEY
```

---

# 🚀 Future Enhancements

- PDF summarization
- YouTube note generation
- Browser extension
- AI learning recommendations
- DSA roadmap
- Spaced repetition
- Flashcards
- Resume analyzer
- Mock interview scoring

---

# 👩‍💻 Author

**Hari Priya**

- GitHub: https://github.com/HariPriya816141
- LinkedIn: https://www.linkedin.com/in/hari-priyaaa/

---

⭐ If you found this project interesting, consider giving it a star.