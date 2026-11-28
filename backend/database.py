import os
import sys
from pathlib import Path
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

_BACKEND_DIR = Path(__file__).resolve().parent
_PROJECT_ROOT = _BACKEND_DIR.parent
if str(_PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(_PROJECT_ROOT))

# Load backend/.env reliably regardless of current working directory
_ENV_PATH = _BACKEND_DIR / ".env"
load_dotenv(dotenv_path=_ENV_PATH)

_DEFAULT_DB_URL = f"sqlite:///{(_PROJECT_ROOT / 'claimguard.db').as_posix()}"
_raw_db_url = os.getenv("DATABASE_URL", "").strip()
if not _raw_db_url or _raw_db_url == "sqlite:///./claimguard.db":
    DATABASE_URL = _DEFAULT_DB_URL
elif _raw_db_url.startswith("sqlite:///./"):
    _rel_path = _raw_db_url[len("sqlite:///./"):]
    DATABASE_URL = f"sqlite:///{(_PROJECT_ROOT / _rel_path).as_posix()}"
else:
    DATABASE_URL = _raw_db_url

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    from backend import models  # noqa: F401
    Base.metadata.create_all(bind=engine)
