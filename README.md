# Family Tree Platform

A comprehensive platform for visualizing family trees, consisting of a Neo4j graph database, a Python/FastAPI backend, and a React/Vite frontend.

## 🚀 Getting Started

### VM Setup
For deployment on a Virtual Machine (VM), please refer to the setup guide which contains the necessary commands for installing Git and Docker:
📄 [docs/docker-setup/Setup_git_docker.odt](docs/docker-setup/Setup_git_docker.odt)

### Running the Application

Once your environment is set up with Docker and Docker Compose, you can start the entire stack with a single command:

```bash
docker-compose up -d --build
```

This will start the following services in the background:
- **Neo4j Database**: The graph database storing family connections.
- **Backend API**: Python FastAPI service impacting with the database.
- **Frontend**: React application for visualizing the graph.

## 🌐 Accessing Services

After the containers are up and running, you can access the services locally:

- **Frontend Application**: [http://localhost:5173](http://localhost:5173)
- **Backend API Docs (Swagger)**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **Neo4j Browser**: [http://localhost:7474](http://localhost:7474)

## 🛠 Development

The project is configured for hot-reloading:
- **Backend**: Changes in the `backend/` directory will automatically reload the server.
- **Frontend**: Changes in the `frontend/` directory will trigger a browser refresh.

### Credentials
- **Neo4j**:
  - Username: `neo4j`
  - Password: `password123`
