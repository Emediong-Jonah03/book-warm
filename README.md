# Book Warm

Book Warm helps developers and readers turn static PDF files into interactive, intelligent reading companions. It takes a standard PDF, extracts the text and structure, and produces an organized library where users can read, listen to high-quality narration, and ask questions about specific chapters. The system handles complex tasks like chapter detection, text-to-speech generation, and context-aware AI responses, allowing teams to build sophisticated digital reading experiences without managing the heavy lifting of file processing and audio synthesis.

## System Architecture

The application follows a client-server architecture where the React frontend communicates with a FastAPI backend. The backend manages PDF parsing, database persistence, and AI inference, while leveraging external services for high-quality audio generation.

```mermaid
flowchart LR
  Client["Web Client\n(React/TanStack)"]
  API["API Server\n(FastAPI)"]
  DB[("PostgreSQL\nDatabase")]
  AI["Google AI Studio\n(Gemini API)"]
  TTS["Kokoro/Piper\nTTS Service"]

  Client -- "HTTP/JSON" --> API
  API -- "Async SQL" --> DB
  API -- "Inference Requests" --> AI
  API -- "Audio Synthesis" --> TTS

  style Client fill:#1e1b4b,stroke:#6366f1,stroke-width:2px,color:#fff
  style API fill:#2e1065,stroke:#8b5cf6,stroke-width:2px,color:#fff
  style DB fill:#0f172a,stroke:#3b82f6,stroke-width:2px,color:#fff
  style AI fill:#451a03,stroke:#f59e0b,stroke-width:2px,color:#fff
  style TTS fill:#4c0519,stroke:#ef4444,stroke-width:2px,color:#fff
```

## Features

### Intelligent PDF Processing

When a user uploads a PDF, the backend doesn't just store the file. It uses `PyMuPDF` to extract text, detect chapter headings using regex patterns, and split the book into logical sections. This allows the reader to jump between chapters and track progress accurately.

```mermaid
sequenceDiagram
  actor User
  participant API as API Server
  participant PDF as PDF Service
  participant DB as Database

  User->>API: POST /api/books (Upload PDF)
  API->>PDF: Extract text & chapters
  PDF->>PDF: Detect headings
  PDF->>API: Return structured data
  API->>DB: Save Book & Chapters
  API->>User: Return Book ID & Metadata
```

### Context-Aware AI Insights

Book Warm generates summaries, key points, and concept definitions for every chapter. Instead of sending the entire book to the AI, it chunks the text and processes it in parallel. Users can also select specific passages to get detailed explanations or ask questions that are grounded only in the current chapter's content.

```mermaid
sequenceDiagram
  actor User
  participant API as API Server
  participant AI as Google AI Studio
  participant DB as Database

  User->>API: POST /api/chapters/{id}/insights/generate
  API->>DB: Fetch chapter text
  API->>AI: Send text chunks for analysis
  AI->>API: Return JSON insights
  API->>DB: Store summary & key points
  API->>User: Return structured insights
```

### Adaptive Text-to-Speech Narration

The system provides high-quality audio narration for both entire chapters and individual pages. It uses Kokoro-FastAPI as the primary engine for natural-sounding speech, with Piper TTS as a local fallback to ensure reliability. Audio is cached and streamed in chunks to allow for precise seeking and playback control.

```mermaid
sequenceDiagram
  actor User
  participant API as API Server
  participant TTS as Kokoro/Piper
  participant Cache as Audio Storage

  User->>API: POST /api/chapters/{id}/audio/prepare
  API->>TTS: Synthesize text chunks
  TTS->>Cache: Save WAV files
  API->>User: Return chunk indices
  User->>API: GET /api/chapters/{id}/audio/{index}
  API->>Cache: Stream audio chunk
  Cache->>User: Return audio data
```

### Interactive Reading Companion

Users can highlight text to get instant explanations or ask follow-up questions. The backend maintains conversation history and ensures that AI responses are strictly relevant to the selected passage and the surrounding chapter context.

## Installation

To run Book Warm locally, you will need Python 3.14, Node.js, and PostgreSQL installed on your machine.

1. **Clone the repository**

   ```bash
   git clone https://github.com/Emediong-Jonah03/book-warm.git
   cd book-warm
   ```

2. **Set up the Backend**
   Navigate to the backend directory and install dependencies using `uv` or `pip`:

   ```bash
   cd backend
   uv sync
   ```

   Create a `.env` file in the `backend` directory with your configuration:

   ```bash
   DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost/bookwarm
   GEMINI_API_KEY=your_google_ai_studio_key
   KOKORO_BASE_URL=http://127.0.0.1:8880
   ```

   Run database migrations:

   ```bash
   alembic upgrade head
   ```

   Start the backend server:

   ```bash
   uv run fastapi dev src/main.py
   ```

3. **Set up the Frontend**
   Navigate to the frontend directory and install dependencies using `bun`:
   ```bash
   cd ../frontend
   bun install
   ```
   Start the development server:
   ```bash
   bun run dev
   ```

## Usage

Once both servers are running, open your browser to `http://localhost:5173`.

1. **Add a Book**: Click the "Add Book" button and select a PDF from your computer. The system will process the file, detect chapters, and add it to your library.
2. **Read**: Click on a book to open the reader. You can navigate pages, jump to specific chapters, and adjust zoom levels.
3. **Listen**: Click "Listen to this chapter" to start audio narration. You can control playback speed, skip forward/backward, and switch between page-level and chapter-level audio.
4. **Ask Questions**: Highlight any text in the reader to see the "Explain" and "Ask" options. Use the companion panel to chat with the AI about the current chapter.

## API Documentation

### Books

#### POST /api/books/

**Description**: Uploads a PDF file, extracts its content, and creates a new book entry.

**Request**:
`multipart/form-data`

- `file`: The PDF file to upload.
- `title` (optional): Custom title for the book.
- `author` (optional): Custom author name.

**Response**:

```json
{
  "id": "uuid-string",
  "title": "The Great Gatsby",
  "author": "F. Scott Fitzgerald",
  "total_pages": 180,
  "current_page": 1,
  "created_at": "2023-10-27T10:00:00Z"
}
```

**Errors**:

- 415: Unsupported media type (not a PDF).
- 413: File size exceeds the configured limit.
- 422: Invalid PDF or extraction failed.

#### GET /api/books/

**Description**: Retrieves a paginated list of all books.

**Query Parameters**:

- `skip` (int, default 0): Number of records to skip.
- `limit` (int, default 20): Number of records to return.

**Response**:

```json
[
  {
    "id": "uuid-string",
    "title": "The Great Gatsby",
    "author": "F. Scott Fitzgerald",
    "total_pages": 180,
    "current_page": 1,
    "created_at": "2023-10-27T10:00:00Z"
  }
]
```

#### GET /api/books/{book_id}

**Description**: Retrieves details for a specific book.

**Response**:

```json
{
  "id": "uuid-string",
  "title": "The Great Gatsby",
  "author": "F. Scott Fitzgerald",
  "total_pages": 180,
  "current_page": 1,
  "created_at": "2023-10-27T10:00:00Z"
}
```

#### DELETE /api/books/{book_id}

**Description**: Deletes a book and its associated artifacts (PDF and audio files).

**Response**:

- 204: No Content (Success).
- 404: Book not found.

#### PUT /api/books/{book_id}/reading-position

**Description**: Updates the current reading position for a book.

**Request**:

```json
{
  "current_page": 45,
  "current_chapter_id": "uuid-string"
}
```

**Response**:

```json
{
  "id": "uuid-string",
  "current_page": 45,
  "current_chapter_id": "uuid-string"
}
```

#### PUT /api/books/{book_id}/listening-position

**Description**: Updates the current listening position for a book.

**Request**:

```json
{
  "listening_chapter_id": "uuid-string",
  "listening_position_seconds": 120.5,
  "listening_page_number": 12,
  "listening_chunk_index": 3
}
```

**Response**:

```json
{
  "id": "uuid-string",
  "listening_chapter_id": "uuid-string",
  "listening_position_seconds": 120.5,
  "listening_page_number": 12,
  "listening_chunk_index": 3
}
```

### Chapters

#### GET /api/chapters/{chapter_id}

**Description**: Retrieves details for a specific chapter.

**Response**:

```json
{
  "id": "uuid-string",
  "book_id": "uuid-string",
  "title": "Chapter 1",
  "chapter_number": 1,
  "start_page": 1,
  "end_page": 15,
  "processing_status": "completed"
}
```

#### PATCH /api/chapters/{chapter_id}

**Description**: Updates chapter metadata, such as the title.

**Request**:

```json
{
  "title": "Introduction: The Valley of Ashes"
}
```

**Response**:

```json
{
  "id": "uuid-string",
  "title": "Introduction: The Valley of Ashes"
}
```

### Insights

#### GET /api/chapters/{chapter_id}/insights

**Description**: Retrieves AI-generated insights for a chapter.

**Response**:

```json
{
  "id": "uuid-string",
  "chapter_id": "uuid-string",
  "summary": "A brief summary of the chapter...",
  "key_points": [
    {
      "text": "Key point text",
      "explanation": "Detailed explanation",
      "source_pages": [1, 2]
    }
  ],
  "concepts": [
    {
      "term": "Concept Name",
      "definition": "Definition text",
      "example": "Example usage"
    }
  ],
  "takeaways": ["Takeaway 1", "Takeaway 2"],
  "updated_at": "2023-10-27T10:00:00Z"
}
```

#### POST /api/chapters/{chapter_id}/insights/generate

**Description**: Triggers the generation of insights for a chapter.

**Query Parameters**:

- `regenerate` (bool, default false): Whether to overwrite existing insights.

**Response**:

```json
{
  "id": "uuid-string",
  "summary": "Generated summary...",
  "key_points": [],
  "concepts": [],
  "takeaways": []
}
```

#### POST /api/chapters/{chapter_id}/explain

**Description**: Generates an explanation for a selected passage of text.

**Request**:

```json
{
  "selected_text": "The text to explain...",
  "save": true
}
```

**Response**:

```json
{
  "explanation": "Detailed explanation of the passage...",
  "saved": true
}
```

### Questions

#### POST /api/chapters/{chapter_id}/questions

**Description**: Asks a question about the chapter content.

**Request**:

```json
{
  "question": "What is the main theme?",
  "selected_passage": "Optional context...",
  "conversation_history": [
    {
      "role": "user",
      "content": "Previous question"
    },
    {
      "role": "assistant",
      "content": "Previous answer"
    }
  ]
}
```

**Response**:

```json
{
  "answer": "The main theme is..."
}
```

### Audio

#### POST /api/chapters/{chapter_id}/audio/prepare

**Description**: Prepares audio chunks for a chapter.

**Response**:

```json
{
  "chapter_id": "uuid-string",
  "status": "processing",
  "total_chunks": 10,
  "available_chunks": [0, 1, 2]
}
```

#### GET /api/chapters/{chapter_id}/audio/{chunk_index}

**Description**: Streams a specific audio chunk for a chapter.

**Response**:

- Audio/WAV file stream.

#### POST /api/chapters/{chapter_id}/answers/audio

**Description**: Generates audio for an AI-generated answer.

**Request**:

```json
{
  "text": "The answer text to synthesize..."
}
```

**Response**:

- Audio/WAV file stream.

#### POST /api/books/{book_id}/pages/{page_number}/audio/prepare

**Description**: Prepares audio chunks for a specific page.

**Response**:

```json
{
  "book_id": "uuid-string",
  "page_number": 12,
  "status": "completed",
  "total_chunks": 5,
  "available_chunks": [0, 1, 2, 3, 4]
}
```

#### GET /api/books/{book_id}/pages/{page_number}/audio/{chunk_index}

**Description**: Streams a specific audio chunk for a page.

**Response**:

- Audio/WAV file stream.

## Environment Variables

| Variable             | Description                                  | Default                                                     |
| :------------------- | :------------------------------------------- | :---------------------------------------------------------- |
| `DATABASE_URL`       | PostgreSQL connection string                 | `postgresql+asyncpg://postgres:postgres@localhost/bookwarm` |
| `GEMINI_API_KEY`     | API key for Google AI Studio                 | Required                                                    |
| `GEMINI_MODEL`       | Model to use for inference                   | `gemini-3.8-flash`                                          |
| `KOKORO_BASE_URL`    | URL for Kokoro-FastAPI service               | `http://127.0.0.1:8880`                                     |
| `KOKORO_API_KEY`     | API key for Kokoro service                   | Optional                                                    |
| `KOKORO_VOICE`       | Voice ID for Kokoro                          | `af_heart`                                                  |
| `KOKORO_SPEED`       | Speech speed multiplier                      | `1.0`                                                       |
| `BOOKS_DIR`          | Directory to store uploaded PDFs             | `backend/storage/books`                                     |
| `AUDIO_DIR`          | Directory to store generated audio           | `backend/storage/audio`                                     |
| `MAX_PDF_SIZE_BYTES` | Maximum allowed PDF size                     | `104857600` (100MB)                                         |
| `ALLOWED_ORIGINS`    | Comma-separated list of allowed CORS origins | `http://localhost:5173,...`                                 |

## Technologies Used

| Technology                                       | Purpose                                  |
| :----------------------------------------------- | :--------------------------------------- |
| [FastAPI](https://fastapi.tiangolo.com/)         | High-performance Python web framework    |
| [SQLAlchemy](https://www.sqlalchemy.org/)        | Async ORM for database interactions      |
| [PostgreSQL](https://www.postgresql.org/)        | Relational database for data persistence |
| [React](https://react.dev/)                      | Frontend UI library                      |
| [TanStack Start](https://tanstack.com/start)     | Full-stack React framework               |
| [TypeScript](https://www.typescriptlang.org/)    | Type-safe JavaScript                     |
| [PyMuPDF](https://pymupdf.readthedocs.io/)       | PDF text extraction and manipulation     |
| [Kokoro TTS](https://github.com/hexgrad/kokoro)  | High-quality text-to-speech engine       |
| [Piper TTS](https://github.com/rhassler/piper)   | Local fallback text-to-speech engine     |
| [Google AI Studio](https://aistudio.google.com/) | AI inference for insights and Q&A        |
| [Alembic](https://alembic.sqlalchemy.org/)       | Database migration tool                  |
| [Bun](https://bun.sh/)                           | JavaScript runtime and package manager   |

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request. For major changes, please open an issue first to discuss what you would like to change.

## Author Info

- **Name**: Emediong Jonah
- **Email**: emediongjonah66@gmail.com
- **LinkedIn**: [linkedin.com/in/emediongdev](https://linkedin.com/in/emediongdev)
- **X (Twitter)**: [x.com/emediong_dev](https://x.com/emediong_dev)
- **Threads** : [threads.com/emediongdev](https://threads.com/emediongdev)

[![Python](https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)

[![Readme was generated by Dokugen](https://img.shields.io/badge/Readme%20was%20generated%20by-Dokugen-brightgreen)](https://dokugen.samueltuoyo.com)
