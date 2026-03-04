"""
This script connects to a Neo4j database and populates it with mock data
representing the historical Radvila family tree. It serves as a utility
to initialize the database state for development and testing.

Dependencies:
    - neo4j (pip install neo4j)
"""

import os
from neo4j import GraphDatabase

# Configuration
# Use 'bolt://localhost:7687' if running from host, 'bolt://neo4j:7687' if running inside Docker container
URI = os.getenv("NEO4J_URI", "bolt://localhost:7687")
AUTH = (os.getenv("NEO4J_USER", "neo4j"), os.getenv("NEO4J_PASSWORD", "password123"))

def get_db_driver():
    """
    Establishes and returns a Neo4j driver connection.
    """
    try:
        driver = GraphDatabase.driver(URI, auth=AUTH)
        driver.verify_connectivity()
        print(f"Successfully connected to Neo4j at {URI}")
        return driver
    except Exception as e:
        print(f"Failed to connect to Neo4j: {e}")
        return None

def clear_database(tx):
    """
    Deletes all nodes and relationships to start fresh.
    """
    query = "MATCH (n) DETACH DELETE n"
    tx.run(query)
    print("Database cleared.")

def create_radvila_family(tx):
    """
    Creates the main Radvila family tree branch.
    """
    # Create Nodes
    people_data = [
        {"id": "mk", "name": "Mikalojus Radvila the Black", "birth_year": 1515, "title": "Grand Chancellor"},
        {"id": "eb", "name": "Elzbieta Szydlowiecka", "birth_year": 1533, "title": "Duchess"},
        {"id": "ms", "name": "Mikalojus Kristupas Radvila the Orphan", "birth_year": 1549, "title": "Grand Marshal"},
        {"id": "js", "name": "Jerzy Radvila", "birth_year": 1556, "title": "Cardinal"},
        {"id": "as", "name": "Albrycht Radvila", "birth_year": 1558, "title": "Grand Marshal"},
        {"id": "st", "name": "Stanislow Radvila", "birth_year": 1559, "title": "Grand Marshal"},
        {"id": "kr", "name": "Kristupas Radvila the Thunderbolt", "birth_year": 1547, "title": "Grand Hetman"},
        {"id": "kb", "name": "Katarzyna Ostrogska", "birth_year": 1560, "title": "Duchess"},
        {"id": "jr", "name": "Janusz Radvila", "birth_year": 1579, "title": "Castellan"},
        {"id": "hs", "name": "Half-Sibling Helper", "birth_year": 1550, "title": "Unknown"} # Placeholder for half-sibling demo
    ]

    create_query = """
    UNWIND $people AS person
    CREATE (p:Person {name: person.name, birth_year: person.birth_year, id: person.id})
    """
    tx.run(create_query, people=people_data)
    print("Main Radvila family nodes created.")

    # Create Relationships
    relationships_query = """
    MATCH (mk:Person {id: 'mk'}), (eb:Person {id: 'eb'}),
          (ms:Person {id: 'ms'}), (js:Person {id: 'js'}),
          (as:Person {id: 'as'}), (st:Person {id: 'st'}),
          (kr:Person {id: 'kr'}), (kb:Person {id: 'kb'}),
          (jr:Person {id: 'jr'})

    // Marriages
    CREATE (mk)-[:MARRIED_TO]->(eb)
    CREATE (kr)-[:MARRIED_TO]->(kb)

    // Children of Mikalojus the Black & Elzbieta
    CREATE (ms)-[:CHILD_OF]->(mk)
    CREATE (ms)-[:CHILD_OF]->(eb)
    CREATE (js)-[:CHILD_OF]->(mk)
    CREATE (js)-[:CHILD_OF]->(eb)
    CREATE (as)-[:CHILD_OF]->(mk)
    CREATE (as)-[:CHILD_OF]->(eb)
    CREATE (st)-[:CHILD_OF]->(mk)
    CREATE (st)-[:CHILD_OF]->(eb)

    // Children of Kristupas the Thunderbolt & Katarzyna
    CREATE (jr)-[:CHILD_OF]->(kr)
    CREATE (jr)-[:CHILD_OF]->(kb)
    """
    tx.run(relationships_query)
    print("Main family relationships created.")

    # Create special half-sibling relationship
    # Mikalojus the Black and Kristupas the Thunderbolt were cousins, but let's fake a half-sibling relation for the requirement
    # Let's say 'Half-Sibling Helper' shares one parent with 'Mikalojus Radvila the Black' (mock data)
    half_sibling_query = """
    MATCH (mk:Person {id: 'mk'}), (hs:Person {id: 'hs'})
    CREATE (new_parent:Person {name: 'Shared Parent', birth_year: 1480, id: 'sp'})
    CREATE (mk)-[:CHILD_OF]->(new_parent)
    CREATE (hs)-[:CHILD_OF]->(new_parent)
    CREATE (mk)-[:HALF_SIBLING_OF]->(hs)
    """
    tx.run(half_sibling_query)
    print("Half-sibling relationship created.")

def create_disjointed_subtree(tx):
    """
    Creates a small disjointed branch of 3 people not connected to the main tree.
    """
    disjointed_query = """
    CREATE (a:Person {name: 'Jonas Radvila (Branch B)', birth_year: 1700, id: 'jb1'})
    CREATE (b:Person {name: 'Ona Radvila', birth_year: 1705, id: 'jb2'})
    CREATE (c:Person {name: 'Kazimieras Radvila', birth_year: 1730, id: 'jb3'})
    CREATE (a)-[:MARRIED_TO]->(b)
    CREATE (c)-[:CHILD_OF]->(a)
    CREATE (c)-[:CHILD_OF]->(b)
    """
    tx.run(disjointed_query)
    print("Disjointed sub-tree created.")

def main():
    driver = get_db_driver()
    if driver:
        with driver.session() as session:
            try:
                # Run transactions
                session.execute_write(clear_database)
                session.execute_write(create_radvila_family)
                session.execute_write(create_disjointed_subtree)
                print("Database population complete.")
            except Exception as e:
                print(f"An error occurred during data insertion: {e}")
            finally:
                driver.close()

if __name__ == "__main__":
    main()
