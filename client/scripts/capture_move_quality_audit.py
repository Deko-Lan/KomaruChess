import asyncio
import json
import sys

import qualia

TABLE_NAME = "komaru-v9-move-quality-audit"
TABLE_TITLE = "Move quality evaluation cases"
PREFIX = "MOVE_QUALITY_AUDIT_RECORDS "


def read_audit_rows(log_path):
    with open(log_path, encoding="utf-8") as log_file:
        for line in log_file:
            if line.startswith(PREFIX):
                return json.loads(line[len(PREFIX):])
    raise ValueError(f"No {PREFIX.strip()} record found in {log_path}")


async def main():
    rows = read_audit_rows(sys.argv[1])
    results = qualia.table(TABLE_NAME, title=TABLE_TITLE, replace_own=True)
    receipt = await results.write(rows, row_ids=[f"v9:{row['case']}" for row in rows])
    print(receipt)


asyncio.run(main())
