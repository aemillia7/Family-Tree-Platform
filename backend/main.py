from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List
from neo4j import GraphDatabase
import os

app = FastAPI()

# --- CORS Configuration (Allow Frontend to talk to Backend) ---
origins = [
    "http://localhost:5173",      # Local development
    "http://127.0.0.1:5173",      # Local IP
    "http://193.219.42.55:5173",  # Your VM IP (Crucial for remote access)
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Best Practice: Load config from Environment Variables (defined in docker-compose.yml)
URI = os.getenv("NEO4J_URI", "bolt://neo4j:7687")
AUTH = (os.getenv("NEO4J_USER", "neo4j"), os.getenv("NEO4J_PASSWORD", "password123"))

# --- Pydantic Models for Response Structure ---
class NetworkNode(BaseModel):
    id: str
    label: str

class NetworkEdge(BaseModel):
    source: str
    target: str
    type: str

class NetworkResponse(BaseModel):
    nodes: List[NetworkNode]
    edges: List[NetworkEdge]

class PersonCreate(BaseModel):
    first_name: str
    last_name: str
    birth_year: int
    gender: str

@app.get("/")
def read_root():
    return {"System": "Family Tree Graph Platform", "Database": "Neo4j"}

@app.get("/db-test")
def test_db_connection():
    """
    Tests the connection to Neo4j by verifying connectivity.
    """
    driver = None
    try:
        # Initialize the driver
        driver = GraphDatabase.driver(URI, auth=AUTH)
        # Verify we can talk to the DB
        driver.verify_connectivity()
        return {"status": "success", "message": "Connected to Neo4j Graph Database!"}
    except Exception as e:
        return {"status": "error", "message": str(e)}
    finally:
        if driver:
            driver.close()

@app.post("/persons/")
def create_person(person: PersonCreate):
    """
    Creates a new Person node in the Neo4j database.
    """
    driver = None
    try:
        driver = GraphDatabase.driver(URI, auth=AUTH)
        
        # Combine names for the 'name' property
        full_name = f"{person.first_name} {person.last_name}"
        
        # Use simple creation query. 
        # Note: elementId() is standard for Neo4j 5+. Older versions use id().
        # We will use 'elementId(p)' for forward compatibility.
        query = """
        CREATE (p:Person {
            name: $name,
            birth_year: $birth_year,
            gender: $gender
        })
        RETURN elementId(p) as id, p.name as name
        """
        
        with driver.session() as session:
            result = session.run(query, name=full_name, birth_year=person.birth_year, gender=person.gender, first_name=person.first_name, last_name=person.last_name)
            record = result.single()
            if record:
                return {"status": "success", "id": record["id"], "name": record["name"]}
            else:
                raise HTTPException(status_code=500, detail="Failed to create person record")
                
    except Exception as e:
        print(f"Error creating person: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        if driver:
            driver.close()



@app.get("/api/network", response_model=NetworkResponse)
def get_network_graph():
    """
    Retrieves all Person nodes and relationships between them to build a graph network.
    Returns JSON object with 'nodes' and 'edges' lists.
    """
    driver = GraphDatabase.driver(URI, auth=AUTH)
    try:
        # Best Practice: Use Cypher projection to return exact primitive values.
        # This avoids overhead and mapping issues with Python driver objects.
        query = """
        MATCH (n:Person)
        OPTIONAL MATCH (n)-[r]->(m:Person)
        RETURN 
            elementId(n) AS source_id, 
            n.name AS source_name,
            elementId(m) AS target_id, 
            m.name AS target_name,
            type(r) AS rel_type
        """
        
        with driver.session() as session:
            result = session.run(query)
            
            nodes_dict = {}
            edges_list = []
            
            for record in result:
                source_id = record["source_id"]
                
                # Add the source node if it doesn't exist in our dictionary
                if source_id not in nodes_dict:
                    nodes_dict[source_id] = NetworkNode(
                        id=source_id,
                        label=record["source_name"] or "Unknown Person"
                    )
                
                target_id = record["target_id"]
                rel_type = record["rel_type"]
                
                # If a relationship exists, target_id and rel_type will be populated
                if target_id and rel_type:
                    
                    # Add the target node if it doesn't exist
                    if target_id not in nodes_dict:
                        nodes_dict[target_id] = NetworkNode(
                            id=target_id,
                            label=record["target_name"] or "Unknown Person"
                        )
                    
                    # Append the edge using the primitive string values
                    edges_list.append(NetworkEdge(
                        source=source_id,
                        target=target_id,
                        type=rel_type
                    ))

            return NetworkResponse(
                nodes=list(nodes_dict.values()),
                edges=edges_list
            )
            
    except Exception as e:
        print(f"Error fetching network: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        driver.close()