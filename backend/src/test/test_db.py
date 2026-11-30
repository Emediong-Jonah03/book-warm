from database.db import engine
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

try:
    with engine.connect() as connection:
        result = connection.execute(text("SELECT version()"))
        print("Connected successfully!")
        print(result.scalar())

except SQLAlchemyError as e:
    print(f"Database connection failed: {e}")
