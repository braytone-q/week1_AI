from fastapi import FastAPI, HTTPException, Depends, status, Form, Request, Response
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from jose import JWTError, jwt
from datetime import datetime, timedelta
from typing import Optional, Dict, List
from pydantic import BaseModel, Field
import bcrypt
import json, os

# =====================================================
# CONFIG
# =====================================================
ACCESS_TOKEN_EXPIRE_MINUTES = 30
REFRESH_TOKEN_EXPIRE_DAYS = 7
SECRET_KEY = "supersecretdevkey"
ALGORITHM = "HS256"

USERS_FILE = "users.json"
RESUME_FILE = "resume_data.json"
PROGRESS_FILE = "progress_data.json"

for file in [USERS_FILE, RESUME_FILE, PROGRESS_FILE]:
    if not os.path.exists(file):
        with open(file, "w") as f:
            json.dump({}, f)

# =====================================================
# APP + SECURITY
# =====================================================
app = FastAPI(title="Mini E-Learning API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # adjust in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="auth/login")

# =====================================================
# MODELS
# =====================================================
class Token(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str

class UserModel(BaseModel):
    username: str = Field(min_length=3, max_length=30, pattern=r'^[a-zA-Z0-9_-]+$')
    password: str = Field(min_length=6)

class Lesson(BaseModel):
    name: str
    video_url: str

class Course(BaseModel):
    id: int
    title: str
    description: str
    instructor: str
    thumbnail: str
    lessons: List[Lesson]

# =====================================================
# UTILITIES
# =====================================================
def load_json(path):
    with open(path, "r") as f:
        return json.load(f)

def save_json(path, data):
    with open(path, "w") as f:
        json.dump(data, f, indent=2)

def get_password_hash(password: str) -> str:
    # Generate salt and hash password
    password_bytes = password.encode('utf-8')
    # Truncate to bcrypt's max length
    if len(password_bytes) > 72:
        password_bytes = password_bytes[:72]
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password_bytes, salt).decode('utf-8')

def verify_password(plain: str, hashed: str) -> bool:
    try:
        # Handle bcrypt's 72-byte limit
        plain_bytes = plain.encode('utf-8')
        if len(plain_bytes) > 72:
            plain_bytes = plain_bytes[:72]
        return bcrypt.checkpw(plain_bytes, hashed.encode('utf-8'))
    except Exception:
        return False

def create_token(data: dict, expires_delta: timedelta):
    to_encode = data.copy()
    to_encode.update({"exp": datetime.utcnow() + expires_delta})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

def decode_token(token: str):
    return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])

def get_current_user(token: str = Depends(oauth2_scheme)) -> str:
    try:
        payload = decode_token(token)
        username: str = payload.get("sub")
        if username is None:
            raise HTTPException(status_code=401, detail="Invalid token")
        return username
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

# =====================================================
# AUTH ENDPOINTS
# =====================================================
from pydantic import BaseModel, constr, validator
import re

class UserCreate(BaseModel):
    username: str
    password: str

    class Config:
        min_anystr_length = 3
        max_anystr_length = 30

    @validator('username')
    def username_alphanumeric(cls, v):
        if not re.match(r'^[a-zA-Z0-9_-]+$', v):
            raise ValueError('Username can only contain letters, numbers, underscore and hyphen')
        return v

    @validator('password')
    def password_valid(cls, v):
        if len(v.encode('utf-8')) > 72:
            raise ValueError('Password cannot be longer than 72 bytes')
        if len(v) < 6:
            raise ValueError('Password must be at least 6 characters')
        return v

@app.post("/auth/register", status_code=201)
def register(username: str = Form(...), password: str = Form(...)):
    try:
        # Validate input using Pydantic model
        user_data = UserModel(username=username, password=password)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    users = load_json(USERS_FILE)
    if user_data.username in users:
        raise HTTPException(status_code=400, detail="Username already exists")
        
    # Hash password and store user
    users[user_data.username] = get_password_hash(user_data.password)
    save_json(USERS_FILE, users)
    return {"message": "User registered successfully"}

@app.post("/auth/login", response_model=Token)
def login(form_data: OAuth2PasswordRequestForm = Depends()):
    users = load_json(USERS_FILE)
    stored_hash = users.get(form_data.username)
    
    if not stored_hash or not verify_password(form_data.password, stored_hash):
        raise HTTPException(
            status_code=400,
            detail="Invalid username or password"
        )
    
    # Generate tokens
    access_token = create_token(
        {"sub": form_data.username}, 
        timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    refresh_token = create_token(
        {"sub": form_data.username, "type": "refresh"}, 
        timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    )
    
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer"
    }

@app.post("/auth/refresh")
def refresh_token(refresh_token: str = Form(...)):
    try:
        payload = decode_token(refresh_token)
        if payload.get("type") != "refresh":
            raise HTTPException(status_code=400, detail="Invalid refresh token type")
        username = payload.get("sub")
        new_access = create_token({"sub": username}, timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
        return {"access_token": new_access, "token_type": "bearer"}
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid refresh token")

# =====================================================
# COURSE DATA
# =====================================================
COURSES = [
    Course(
        id=1,
        title="Introduction to Python Programming",
        description="A comprehensive introduction to Python programming language. Learn Python from scratch, covering fundamental concepts, data structures, and practical coding examples.",
        instructor="freeCodeCamp.org",
        thumbnail="https://img.youtube.com/vi/nLRL_NcnK-4/maxresdefault.jpg",
        lessons=[
            Lesson(name="Learn Python - Full Course for Beginners", video_url="https://www.youtube.com/embed/nLRL_NcnK-4"),
        ],
    ),
    Course(
        id=2,
        title="Web Design Fundamentals",
        description="Master HTML and CSS by building real-world projects. Learn responsive web design, CSS Grid, Flexbox, and build modern, professional websites from scratch.",
        instructor="freeCodeCamp.org",
        thumbnail="https://img.youtube.com/vi/j6Ule7GXaRs/maxresdefault.jpg",
        lessons=[
            Lesson(name="Build Your First Website - HTML & CSS Tutorial", video_url="https://www.youtube.com/embed/j6Ule7GXaRs"),
        ],
    ),
    Course(
        id=3,
        title="JavaScript Full Course",
        description="Learn JavaScript from scratch. Master fundamentals, DOM manipulation, async programming, and build real-world applications. Perfect for beginners starting their web development journey.",
        instructor="freeCodeCamp.org",
        thumbnail="https://img.youtube.com/vi/PkZNo7MFNFg/maxresdefault.jpg",
        lessons=[
            Lesson(name="JavaScript Programming - Full Course", video_url="https://www.youtube.com/embed/PkZNo7MFNFg"),
        ],
    ),
    Course(
        id=4,
        title="React.js for Beginners",
        description="Comprehensive React.js course covering components, hooks, state management, and modern React practices. Build powerful web applications with the most popular front-end library.",
        instructor="freeCodeCamp.org",
        thumbnail="https://img.youtube.com/vi/bMknfKXIFA8/maxresdefault.jpg",
        lessons=[
            Lesson(name="React Course - Beginner's Tutorial for React JavaScript Library", video_url="https://www.youtube.com/embed/bMknfKXIFA8"),
        ],
    ),
    Course(
        id=5,
        title="Data Structures & Algorithms",
        description="Master the core concepts of Data Structures and Algorithms. Learn about arrays, linked lists, trees, graphs, and essential algorithms for solving complex programming problems.",
        instructor="freeCodeCamp.org",
        thumbnail="https://img.youtube.com/vi/RBSGKlAvoiM/maxresdefault.jpg",
        lessons=[
            Lesson(name="Data Structures and Algorithms - Full Course for Beginners", video_url="https://www.youtube.com/embed/RBSGKlAvoiM"),
        ],
    ),
    Course(
        id=6,
        title="SQL Database Programming",
        description="Complete SQL course covering database design, queries, relationships, and advanced SQL concepts. Learn to manage and analyze data effectively using SQL.",
        instructor="freeCodeCamp.org",
        thumbnail="https://img.youtube.com/vi/HXV3zeQKqGY/maxresdefault.jpg",
        lessons=[
            Lesson(name="SQL Tutorial - Full Database Course for Beginners", video_url="https://www.youtube.com/embed/HXV3zeQKqGY"),
        ],
    ),
    Course(
        id=7,
        title="Machine Learning for Beginners",
        description="Introduction to Machine Learning and Data Science. Learn about neural networks, deep learning, and practical ML applications using Python and TensorFlow.",
        instructor="freeCodeCamp.org",
        thumbnail="https://img.youtube.com/vi/NWONeJKn6kc/maxresdefault.jpg",
        lessons=[
            Lesson(name="Machine Learning Course for Beginners", video_url="https://www.youtube.com/embed/NWONeJKn6kc"),
        ],
    ),
    Course(
        id=8,
        title="Git and GitHub for Beginners",
        description="Master version control with Git and GitHub. Learn repository management, branching, merging, and collaboration workflows used in professional software development.",
        instructor="freeCodeCamp.org",
        thumbnail="https://img.youtube.com/vi/RGOj5yH7evk/maxresdefault.jpg",
        lessons=[
            Lesson(name="Git and GitHub for Beginners - Crash Course", video_url="https://www.youtube.com/embed/RGOj5yH7evk"),
        ],
    ),
]

# =====================================================
# COURSES + PROGRESS
# =====================================================
@app.get("/courses", response_model=List[Course])
def get_courses(page: int = 1, limit: int = 6, user: str = Depends(get_current_user)):
    start = (page - 1) * limit
    end = start + limit
    return COURSES[start:end]

@app.get("/progress/{course_id}")
def get_progress(course_id: int, user: str = Depends(get_current_user)):
    data = load_json(PROGRESS_FILE)
    user_data = data.get(user, {}).get(str(course_id), {"completed_lessons": 0, "total_lessons": len(COURSES[course_id-1].lessons)})
    return user_data

@app.post("/progress/{course_id}")
def update_progress(course_id: int, body: Dict[str, int], user: str = Depends(get_current_user)):
    data = load_json(PROGRESS_FILE)
    data.setdefault(user, {})[str(course_id)] = body
    save_json(PROGRESS_FILE, data)
    return {"message": "Progress updated"}

# =====================================================
# RESUME ENDPOINTS
# =====================================================
@app.get("/resume/{course_id}/{lesson_name}")
def get_resume(course_id: int, lesson_name: str, user: str = Depends(get_current_user)):
    data = load_json(RESUME_FILE)
    return {"timestamp": data.get(user, {}).get(str(course_id), {}).get(lesson_name, 0)}

@app.post("/resume/{course_id}/{lesson_name}")
def save_resume(course_id: int, lesson_name: str, body: Dict[str, float], user: str = Depends(get_current_user)):
    data = load_json(RESUME_FILE)
    data.setdefault(user, {}).setdefault(str(course_id), {})[lesson_name] = body.get("timestamp", 0)
    save_json(RESUME_FILE, data)
    return {"message": "Timestamp saved"}

# =====================================================
# STREAMING VIDEO ENDPOINT
# =====================================================
@app.get("/stream/{filename}")
def stream_video(filename: str, request: Request):
    file_path = os.path.join("videos", filename)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Video not found")

    file_size = os.path.getsize(file_path)
    range_header = request.headers.get("range")
    if range_header:
        start_str, end_str = range_header.replace("bytes=", "").split("-")
        start = int(start_str)
        end = int(end_str) if end_str else file_size - 1
    else:
        start, end = 0, file_size - 1

    chunk_size = (end - start) + 1
    with open(file_path, "rb") as f:
        f.seek(start)
        data = f.read(chunk_size)

    headers = {
        "Content-Range": f"bytes {start}-{end}/{file_size}",
        "Accept-Ranges": "bytes",
        "Content-Length": str(chunk_size),
        "Content-Type": "video/mp4",
    }
    return StreamingResponse(iter([data]), status_code=206, headers=headers)

# =====================================================
# STATIC VIDEOS
# =====================================================
os.makedirs("videos", exist_ok=True)
app.mount("/videos", StaticFiles(directory="videos"), name="videos")
