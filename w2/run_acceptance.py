"""Run each existing test once and report the evidence available per A01–A18."""
import argparse
from collections import defaultdict
import os
import re
import unittest

import test_contract


class Evidence(unittest.TextTestResult):
    def startTest(self, test):
        super().startTest(test)
        self.outcomes[test.id()] = "未完成"

    def addSuccess(self, test):
        super().addSuccess(test)
        self.outcomes[test.id()] = "通过"

    def addSkip(self, test, reason):
        super().addSkip(test, reason)
        self.outcomes[test.id()] = "跳过"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.outcomes = {}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--with-backend", action="store_true", help="同时运行隔离后端的只读探针")
    args = parser.parse_args()
    suite = unittest.defaultTestLoader.loadTestsFromModule(test_contract)
    if args.with_backend:
        if not os.environ.get("W2_BACKEND_TEST_PORT"):
            parser.error("--with-backend requires W2_BACKEND_TEST_PORT")
        import test_backend
        suite.addTests(unittest.defaultTestLoader.loadTestsFromModule(test_backend))
    result = unittest.TextTestRunner(verbosity=2, resultclass=Evidence).run(suite)
    checks = defaultdict(lambda: defaultdict(list))
    for test, outcome in result.outcomes.items():
        source = test.split(".")[0]
        for case in re.findall(r"A\d\d", test):
            checks[case][source].append(outcome)
    print("编号  Mock/静态子断言  真实后端子断言  真机")
    for number in range(1, 19):
        row = checks[f"A{number:02d}"]
        mock = "、".join(row.get("test_contract", ["待专项"]))
        backend = "、".join(row.get("test_backend", ["待执行"]))
        print(f"A{number:02d}   {mock}   {backend}   待真机")
    return 0 if result.wasSuccessful() else 1


if __name__ == "__main__":
    raise SystemExit(main())
