import logging
import logging.config
import os
import re

class SensitiveDataFilter(logging.Filter):
    def __init__(self, name=""):
        super().__init__(name)
        self.mask_patterns = [
            (re.compile(r'password=[\'"]?[^\s\'"]+[\'"]?'), 'password=***'),
            (re.compile(r'Bearer\s+[a-zA-Z0-9_\-\.]+'), 'Bearer ***'),
            (re.compile(r'token=[\'"]?[a-zA-Z0-9_\-\.]+[\'"]?'), 'token=***')
        ]

    def filter(self, record):
        if isinstance(record.msg, str):
            for pattern, repl in self.mask_patterns:
                record.msg = pattern.sub(repl, record.msg)
        return True

def setup_logging():
    log_directory = "/tmp/logs"
    if not os.path.exists(log_directory):
        os.makedirs(log_directory)

    logging_config = {
        "version": 1,
        "disable_existing_loggers": False,
        "formatters": {
            "simple": {
                "format": "[%(levelname)s|%(module)s|L%(lineno)d] %(asctime)s: %(message)s",
                "datefmt": "%Y-%m-%dT%H:%M:%S%z"
            },
        },
        "filters": {
            "sensitive": {
                "()": SensitiveDataFilter
            }
        },
        "handlers": {
            "console": {
                "class": "logging.StreamHandler",
                "level": "INFO",
                "formatter": "simple",
                "stream": "ext://sys.stderr",
                "filters": ["sensitive"]
            },
            "file": {
                "class": "logging.handlers.TimedRotatingFileHandler",
                "level": "DEBUG",
                "formatter": "simple",
                "filename": os.path.join(log_directory, "app.log"),
                "when": "midnight",
                "backupCount": 7,
                "encoding": "utf-8",
                "filters": ["sensitive"]
            }
        },
        "loggers": {
            "root": {
                "level": "DEBUG",
                "handlers": ["console", "file"]
            }
        }
    }

    logging.config.dictConfig(logging_config)
