# Mini E-Learning Platform

A modern, lightweight e-learning platform built with FastAPI and vanilla JavaScript. Features user authentication, course progress tracking, and integrated video content from freeCodeCamp.

## 🚀 Features

- **User Authentication**
  - Secure registration and login
  - JWT-based authentication
  - Token refresh mechanism
  - Password hashing with bcrypt

- **Course Management**
  - 8 comprehensive courses
  - Interactive course previews
  - Progress tracking
  - Course completion marking
  - Video content integration

- **Modern UI/UX**
  - Responsive design
  - Animated interactions
  - Breadcrumb navigation
  - Interactive course cards
  - Smooth transitions

## 🛠️ Tech Stack

### Backend
- FastAPI
- Python 3.x
- JWT authentication
- bcrypt password hashing
- JSON-based data storage

### Frontend
- Vanilla JavaScript
- HTML5
- CSS3
- Responsive Design
- YouTube video embedding

## 📁 Project Structure

```
nm/
├── backend/
│   ├── main.py           # FastAPI application
│   ├── users.json        # User data storage
│   ├── progress_data.json# Course progress storage
│   └── resume_data.json  # Video progress storage
├── app.js               # Frontend JavaScript
├── index.html          # Main HTML file
└── style.css          # Styling
```

## 🚦 Getting Started

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd nm
   ```

2. **Install backend dependencies**
   ```bash
   pip install fastapi uvicorn python-jose[cryptography] bcrypt python-multipart
   ```

3. **Start the backend server**
   ```bash
   cd backend
   uvicorn main:app --reload
   ```

4. **Open the frontend**
   - Open `index.html` in a web browser
   - Or serve with a local server:
     ```bash
     python -m http.server 8080
     ```

## 🔒 API Endpoints

### Authentication
- `POST /auth/register` - Register new user
- `POST /auth/login` - User login
- `POST /auth/refresh` - Refresh access token

### Courses
- `GET /courses` - List all courses
- `GET /progress/{course_id}` - Get course progress
- `POST /progress/{course_id}` - Update course progress

### Video Progress
- `GET /resume/{course_id}/{lesson_name}` - Get video timestamp
- `POST /resume/{course_id}/{lesson_name}` - Save video timestamp

## 🎓 Available Courses

1. **Introduction to Python Programming**
   - Comprehensive Python fundamentals
   - Source: freeCodeCamp.org

2. **Web Design Fundamentals**
   - HTML, CSS, and responsive design
   - Source: freeCodeCamp.org

3. **JavaScript Full Course**
   - Complete JavaScript programming
   - Source: freeCodeCamp.org

4. **React.js for Beginners**
   - Modern React development
   - Source: freeCodeCamp.org

5. **Data Structures & Algorithms**
   - Essential computer science concepts
   - Source: freeCodeCamp.org

6. **SQL Database Programming**
   - Complete database management
   - Source: freeCodeCamp.org

7. **Machine Learning for Beginners**
   - ML and Data Science basics
   - Source: freeCodeCamp.org

8. **Git and GitHub for Beginners**
   - Version control fundamentals
   - Source: freeCodeCamp.org

## 🔐 Security Features

- Password hashing with bcrypt
- JWT token authentication
- Token refresh mechanism
- Secure password validation
- Protected API endpoints

## 💡 User Experience

- Interactive course previews
- Progress tracking
- Video position saving
- Responsive design
- Breadcrumb navigation
- Animated interactions

## 🎨 Styling

- Modern, clean interface
- Consistent color scheme
- Responsive grid layout
- Interactive animations
- Mobile-friendly design

## 📝 Development Notes

- Uses JSON files for data storage (can be replaced with a database)
- Includes development-mode CORS settings
- Frontend uses vanilla JavaScript for simplicity
- Video content sourced from freeCodeCamp.org

## 🙏 Acknowledgments

- Course content provided by [freeCodeCamp.org](https://www.freecodecamp.org)
- Video hosting by YouTube
- Icons and design inspiration from various open-source projects


