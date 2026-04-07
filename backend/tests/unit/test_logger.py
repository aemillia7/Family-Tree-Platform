import logging
from logger import SensitiveDataFilter

def test_sensitive_data_filter_masks_passwords():
    # Arrange
    sens_filter = SensitiveDataFilter()
    test_msg = "Failed login with password='mySuperSecretPassword123' for user."
    record = logging.LogRecord(
        name="test_logger", level=logging.INFO, pathname="", lineno=0,
        msg=test_msg, args=(), exc_info=None
    )
    
    # Act
    sens_filter.filter(record)
    
    # Assert
    assert "mySuperSecretPassword123" not in record.msg
    assert "password=***" in record.msg

def test_sensitive_data_filter_masks_bearer_tokens():
    # Arrange
    sens_filter = SensitiveDataFilter()
    test_msg = "Invalid token: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
    record = logging.LogRecord(
        name="test_logger", level=logging.INFO, pathname="", lineno=0,
        msg=test_msg, args=(), exc_info=None
    )
    
    # Act
    sens_filter.filter(record)
    
    # Assert
    assert "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9" not in record.msg
    assert "Bearer ***" in record.msg