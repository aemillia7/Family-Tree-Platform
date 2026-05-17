from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from database import engine, get_db
from models import Base
from routers import auth, persons, network, workspace, merge, linkage, admin
from fastapi import Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from logger import setup_logging
import logging

setup_logging()
logger = logging.getLogger(__name__)

# Initialize database tables 
# (Note: For production, using Alembic for migrations is the recommended best practice)
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Family Tree API",
    description="Backend for the Family Tree Platform",
    version="1.0.0"
)

# Configure CORS for frontend access
origins = [
    "http://localhost:5173",      
    "http://127.0.0.1:5173",      
    "http://193.219.42.55:5173",  
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register all extracted routers
app.include_router(auth.router)
app.include_router(persons.router)
app.include_router(network.router)
app.include_router(workspace.router)
app.include_router(merge.router)
app.include_router(linkage.router)
app.include_router(admin.router)

@app.get("/", tags=["health"])
def read_root():
    """
    Basic health check endpoint to verify API and server status.
    """
    return {
        "System": "Family Tree Graph Platform", 
        "Database": "PostgreSQL", 
        "Status": "Healthy"
    }

@app.get("/db-test", tags=["health"])
def test_db_connection(db: Session = Depends(get_db)):
    """
    Directly verifies database connectivity by executing a simple SQL query.
    """
    try:
        # Execute a minimal query to check the connection
        db.execute(text("SELECT 1"))
        return {"status": "success", "message": "Connected to PostgreSQL Database!"}
    except Exception as e:
        return {"status": "error", "message": str(e)}