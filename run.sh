echo "Starting frontend..."
cd frontend || exit 1
bun dev &

echo "Starting backend..."
cd ../backend || exit 1
uv run fastapi dev src/main.py &

wait