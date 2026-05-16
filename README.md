# Family Tree Platform

A comprehensive platform for visualizing family trees, consisting of a PostgreSQL database, a Python/FastAPI backend, and a React/Vite frontend.

## 🚀 Getting Started

### VM Setup
For deployment on a Virtual Machine (VM), please refer to the setup guide which contains the necessary commands for installing Git and Docker:
📄 [docs/docker-setup/Setup_git_docker.odt](docs/docker-setup/Setup_git_docker.odt)

### Running the Application

Once your environment is set up with Docker and Docker Compose, you can start the entire stack with a single command:

```bash
docker compose up -d --build
```

This will start the following services in the background:
- **Postgres Database**: Retational database storing family members and links.
- **Backend API**: Python FastAPI service interacting with the database.
- **Frontend**: React application for visualizing the family tree.

## 🌐 Accessing Services

After the containers are up and running, you can access the services locally:

- **Frontend Application**: [http://localhost:5173](http://localhost:5173)
- **Backend API Docs (Swagger)**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **Postgres Database**: port `5432`

## 🛠 Development

The project is configured for hot-reloading:
- **Backend**: Changes in the `backend/` directory will automatically reload the server.
- **Frontend**: Changes in the `frontend/` directory will trigger a browser refresh.

## 🧪 Testing

The backend utilizes `pytest` for a robust, automated test suite. It covers standalone unit logic, strict database constraints (PostgreSQL), and RESTful API endpoints. 

To execute the test suite, ensure your Docker containers are running (`docker compose up -d`), then use the following commands:

**Run the entire backend test suite:**
```bash
docker compose exec backend pytest
```

### Credentials
- **Postgres**:
  - Username: `postgres`
  - Password: `password123`
  - Database: `family_tree`


### Populate Database:

```bash
docker exec -it family_tree_backend python populate_db.py
```

### Populate Database Record Linkage:

```bash
docker exec -it family_tree_backend python record_linkage/import_synthetic_data.py
```


