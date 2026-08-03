# KnoHired

KnoHired is an AI-powered learning and interview preparation platform designed to help users organize their technical knowledge, practice interviews, and track their learning journey in one place.

## Features

- 📚 Capture and organize technical knowledge
- 🗂️ Personal Knowledge Vault
- 🤖 AI Coach powered by Google Gemini
- 🎤 AI Interview Arena
- 📈 Learning Journey Dashboard
- 📊 Interactive Home Dashboard
- ☁️ MongoDB Atlas Integration

## Tech Stack

### Frontend
- React.js
- React Router
- Bootstrap
- Axios
- CSS

### Backend
- Node.js
- Express.js
- MongoDB Atlas
- Mongoose
- Google Gemini API

## Project Structure

```
client/
server/
```

## Installation

### Clone the repository

```bash
git clone <repository-url>
```

### Install dependencies

Frontend

```bash
cd client
npm install
```

Backend

```bash
cd server
npm install
```

### Environment Variables

Create a `.env` file inside the server folder.

```
PORT=5000
MONGO_URI=your_mongodb_connection_string
GEMINI_API_KEY=your_gemini_api_key
JWT_SECRET=your_secret_key
```

### Run Backend

```bash
npm run dev
```

### Run Frontend

```bash
npm run dev
```

## Future Enhancements

- Automatic YouTube note generation
- PDF summarization
- Browser extension for quick capture
- Personalized AI learning recommendations
- DSA practice module
- Adaptive interview preparation

## Author

Hari Priya