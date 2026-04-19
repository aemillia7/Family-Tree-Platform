sequenceDiagram
    autonumber
    participant Client as Client (Frontend)
    participant Router as API Router (persons.py)
    participant Schema as Pydantic (schema.py)
    participant Auth as Security (security.py)
    participant CRUD as Business Logic (crud.py)
    participant DB as Database (PostgreSQL)

    Client->>Router: POST /persons/ (PersonCreate JSON)
    
    rect rgb(240, 240, 240)
        Note over Router, Schema: 1. Schema Validation
        Router->>Schema: Validate Input Payload
        alt Invalid Data
            Schema-->>Client: 422 Unprocessable Entity
        else Valid Data
            Schema-->>Router: Validated Data Object
        end
    end

    rect rgb(240, 248, 255)
        Note over Router, Auth: 2. Authentication & Dependencies
        Router->>Auth: get_current_user(token)
        alt Invalid/Expired Token
            Auth-->>Client: 401 Unauthorized
        else Valid Token
            Auth-->>Router: User Object
        end
    end

    rect rgb(230, 255, 230)
        Note over Router, DB: 3. Execution & Persistence
        Router->>CRUD: create_person(db, person)
        CRUD->>DB: INSERT INTO person (given_name, branch_id...)
        DB-->>CRUD: Returned Record (with UUID)
        CRUD-->>Router: Person SQLAlchemy Model
        Router-->>Client: 200 OK {status: "success", id, name}
    end