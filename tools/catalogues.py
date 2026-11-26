"""Render the Octokit research inventory into the repository's Markdown catalogues."""

import argparse
from collections import defaultdict
import json
from pathlib import Path
import re
import subprocess
import sys

TOOLS = Path(__file__).resolve().parent
DOCS = TOOLS.parent / "docs" / "upstream"
METHODS = "@octokit/plugin-rest-endpoint-methods"
PAGINATE = "@octokit/plugin-paginate-rest"
REQUEST = "@octokit/request"
YES = "yes"
EMPTY = "—"


def code(value):
    return "`" + str(value).replace("|", "&#124;").replace("\n", " ") + "`"


def source(data, package, path):
    version = data["packages"][package]["version"]
    return f"https://unpkg.com/{package}@{version}/{path}"


def markdown_table(headers, rows, alignment=None):
    def row(cells):
        return "| " + " | ".join(map(str, cells)) + " |"

    return "\n".join([row(headers), row(alignment or ["---"] * len(headers)), *map(row, rows)])


def behavior(spec):
    def compact(obj):
        return json.dumps(obj, separators=(",", ":"))

    fields = []
    if len(spec) > 1 and spec[1]:
        fields.append("defaults " + code(compact(spec[1])))
    if len(spec) > 2:
        for key, value in spec[2].items():
            if key == "deprecated":
                fields.append("deprecated")
            elif key == "renamed":
                fields.append("renamed to " + code(".".join(value)))
            else:
                fields.append(code(key) + " " + code(compact(value)))
    return ", ".join(fields) or EMPTY


def rest(data):
    pages = {}
    endpoints = data["endpoints"]
    paginated = set(data["paginatingEndpoints"])
    named = set()
    counts = []
    for namespace, methods in sorted(endpoints.items()):
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9]*", namespace):
            raise ValueError(f"Unsupported REST namespace: {namespace!r}")
        rows = []
        for name, spec in sorted(methods.items()):
            route = spec[0]
            named.add(route)
            rows.append((code(name), code(route), YES if route in paginated else EMPTY, behavior(spec)))
        pages[f"rest/{namespace}.md"] = f"""# rest.{namespace}

Method names below are relative to {code("github.rest." + namespace)}. The binding invokes the original method, including any listed defaults or decorations.

[Catalogue and sources](README.md)

{markdown_table(["Method", "Upstream route", "Pagination", "SDK behavior"], rows)}
"""
        count_paginated = sum(spec[0] in paginated for spec in methods.values())
        counts.append((f"[{namespace}]({namespace}.md)", len(methods), count_paginated))

    raw = set(data["types"][REQUEST]["routes"])
    method_count = sum(len(methods) for methods in endpoints.values())
    pages["rest/README.md"] = f"""# Named REST methods and route coverage

The standard profile has **{method_count:,} named methods** across **{len(endpoints)} namespaces** covering **{len(named)} distinct route templates**. Paginate-rest publishes **{len(paginated)} known routes**. The raw request declaration resolves **{len(raw):,} literal routes**. These are separately versioned sets.

Read a namespace for its method names, routes, named-method defaults and SDK decorations. The pagination column means exact membership in the plugin’s exported route list. A method’s HTTP verb or name alone cannot establish eligibility. Each row identifies the upstream callable that its binding wraps.

[Route-only entries and version differences](routes.md) · [Binding contract](../../../src/octokit/rest/README.md) · [Named endpoint table]({source(data, METHODS, "dist-src/generated/endpoints.js")}) · [Pagination table]({source(data, PAGINATE, "dist-src/generated/paginating-endpoints.js")})

{markdown_table(["Namespace", "Named methods", "Methods on a listed pagination route"], counts, ["---", "---:", "---:"])}
"""
    pages["rest/routes.md"] = route_differences(data, named, paginated)
    return pages


def route_differences(data, named, paginated):
    # The same version can be shared by several consumers. Keep distinct majors
    # separate even when npm happens to hoist one of them to node_modules/.
    versions = {}
    consumers = defaultdict(list)
    for consumer in (REQUEST, METHODS, PAGINATE, "octokit"):
        info = data["types"][consumer]
        version = info["version"]
        routes = set(info["routes"])
        if version in versions and versions[version] != routes:
            raise ValueError(f"Conflicting Endpoints declarations for version {version}")
        versions[version] = routes
        consumers[version].append(consumer)
    raw = set(data["types"][REQUEST]["routes"])
    all_routes = named.union(paginated, *versions.values())
    rows = []
    for route in sorted(all_routes):
        if route in named and all(route in routes for routes in versions.values()):
            continue
        membership = [route in named, *(route in routes for routes in versions.values()), route in paginated]
        rows.append([code(route), *(YES if present else EMPTY for present in membership)])

    resolutions = [
        f"- `@octokit/types@{v}` ({len(routes):,} literal routes) is used by {', '.join(map(code, consumers[v]))}."
        for v, routes in versions.items()
    ]
    links = [
        f"[Types {v}](https://unpkg.com/@octokit/types@{v}/dist-types/generated/Endpoints.d.ts)"
        for v in versions
    ]
    headers = ["Exact route", "Named", *("Types " + v for v in versions), "Pagination"]
    return "\n".join([
        "# Route-only entries and version differences", "", *resolutions, "",
        f"{len(raw - named)} request routes have no named method at this baseline. "
        f"{len(named - raw)} distinct named route templates are absent from the request map. "
        "An absent literal can still be passed via the dynamic overload. Match exact upstream route strings, including template variables.",
        "", "This table lists every route without a named method and every named route missing from a type map. "
        "Other routes are covered by the namespace tables and appear in every type map. "
        "The final column is the pagination plugin’s own classification.",
        "", " · ".join(["[Named methods](README.md)", *links]), "", markdown_table(headers, rows), "",
    ])


def webhooks(data):
    families = defaultdict(list)
    events = data["emitterEventNames"]
    for event in events:
        family, _, action = event.partition(".")
        families[family].append(action)
    rows = [
        (code(family), YES if "" in actions else EMPTY, ", ".join(code(a) for a in actions if a) or EMPTY)
        for family, actions in sorted(families.items())
    ]
    version = data["packages"]["@octokit/webhooks"]["version"]
    return f"""# Webhook event and action inventory

The exported emitter table in @octokit/webhooks {version} contains {len(events)} registration names. In each row, a bare subscription listens to the event; action suffixes form names such as `pull_request.opened`. Use the upstream payload mapping for narrowing, and preserve `onAny` and `onError` independently. The SDK’s table is a release snapshot.

[Webhook binding](../../src/octokit/webhooks/README.md) · [Published event names]({source(data, "@octokit/webhooks", "dist-src/generated/webhook-names.js")})

{markdown_table(["Event", "Bare subscription", "Action suffixes"], rows)}
"""


def enterprise(data):
    groups = defaultdict(lambda: defaultdict(list))
    profiles = []
    for key, profile in sorted(data["enterprise"].items()):
        if key == "cloud":
            label = "Cloud"
        else:
            label = key[0] + "." + key[1:].replace("-admin", " admin")
        methods = profile["methods"]
        url = source(data, profile["pkg"], "dist-src/generated/" + profile["filename"])
        profiles.append((label, sum(map(len, methods.values())), f"[Published table]({url})"))
        for namespace, operations in methods.items():
            if key == "cloud":
                group = "cloud"
            elif key.endswith("-admin"):
                group = "admin"
            else:
                group = "server-" + ("a-g" if namespace[0] < "h" else "h-p" if namespace[0] < "q" else "q-z")
            for name, spec in operations.items():
                groups[group][(namespace + "." + name, spec[0], behavior(spec))].append(label)
    pages = {}
    for group, entries in sorted(groups.items()):
        rows = [(code(name), code(route), ", ".join(labels), details)
                for (name, route, details), labels in sorted(entries.items())]
        pages[f"enterprise/{group}.md"] = "\n".join([
            "# Enterprise methods · " + group, "", "[Profile definitions and source tables](README.md)", "",
            markdown_table(["Method", "Exact SDK route", "Profiles", "SDK behavior"], rows), "",
        ])
    unpublished = ""
    if data["enterpriseUnexported"]:
        unpublished = " The tarball also contains unexported tables " + ", ".join(map(code, data["enterpriseUnexported"])) + "."
    pages["enterprise/README.md"] = "\n".join([
        "# Enterprise plugin coverage", "",
        "Separate optional client profiles. The Enterprise Cloud plugin and each GHES regular/admin factory supply top-level SDK namespaces. "
        "Package version determines the available factories. A server release is never inferred from the existence of a method in the standard Octokit REST catalogue.",
        "", "Each row counts the names in the endpoint table for an exported factory." + unpublished, "",
        markdown_table(["Factory profile", "Named methods", "Published endpoint data"], profiles, ["---", "---:", "---"]), "",
        "Profiles with the same method, route and decoration share a row. A change of route or default gets a separate row.", "",
        *(f"- [{group}]({group}.md)" for group in sorted(groups)), "",
    ])
    return pages


def profiles(data):
    # The package table is generated. Distribution descriptions and accompanying
    # research stay editable. A changed/missing heading must fail visibly.
    document = (DOCS / "profiles.md").read_text()
    header = "| Package and release | Runtime values |"
    before, separator, tail = document.partition(header + "\n")
    if not separator or "\n\n" not in tail or header in tail:
        raise ValueError("Cannot locate the unique package exports table in profiles.md")
    _, after = tail.split("\n\n", 1)
    rows = []
    for name, info in sorted(data["packages"].items()):
        label = f"[{name} {info['version']}]({source(data, name, 'package.json')})"
        rows.append((label, ", ".join(map(code, info["values"])) or "Type declarations"))
    return before + markdown_table(["Package and release", "Runtime values"], rows) + "\n\n" + after


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--write", action="store_true", help="update the checked-in catalogues")
    mode.add_argument("--check", action="store_true", help="report drift without writing")
    args = parser.parse_args()

    inventory = subprocess.check_output(["node", TOOLS / "inventory.mjs"], text=True)
    data = json.loads(inventory)
    pages = {**rest(data), **enterprise(data), "profiles.md": profiles(data), "webhook-events.md": webhooks(data)}
    stale = []
    for dirname, heading in [("rest", "# rest."), ("enterprise", "# Enterprise methods · ")]:
        for path in sorted((DOCS / dirname).glob("*.md")):
            if path.relative_to(DOCS).as_posix() not in pages and path.read_text().startswith(heading):
                stale.append(path)
    changed = []
    for name, body in pages.items():
        path = DOCS / name
        if not path.exists() or path.read_bytes() != body.encode():
            changed.append(name)
            if args.write:
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(body.encode())
    for path in stale:
        changed.append(path.relative_to(DOCS).as_posix() + " (obsolete)")
        if args.write:
            path.unlink()
    for name in changed:
        print(name)
    print(f"{len(pages)} catalogues checked, {len(changed)} differences")
    return int(args.check and bool(changed))


if __name__ == "__main__":
    sys.exit(main())
