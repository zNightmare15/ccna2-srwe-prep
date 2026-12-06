import concurrent.futures
import hashlib
import json
import os
import re
import shutil
import sys
from pathlib import Path
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup, Tag

sys.stdout.reconfigure(encoding="utf-8")

ROOT_DIR = Path(__file__).resolve().parent.parent
PUBLIC_DIR = ROOT_DIR / "public"
IMAGES_DIR = PUBLIC_DIR / "images" / "questions"
DATA_DIR = PUBLIC_DIR / "data"

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    )
}

COURSE_FINAL_URL = (
    "https://itexamanswers.net/ccna-2-v7-0-final-exam-answers-full-switching-routing-and-wireless-essentials.html"
)

MODULE_GROUPS = [
    {
        "id": "srwe-block-1-4",
        "title": "Modules 1 – 4: Switching Concepts, VLANs, and Inter-VLAN Routing",
        "shortTitle": "Modules 1–4: VLANs & Inter-VLAN",
        "category": "module-group",
        "modules": [1, 2, 3, 4],
    },
    {
        "id": "srwe-block-5-6",
        "title": "Modules 5 – 6: Redundant Networks (STP & EtherChannel)",
        "shortTitle": "Modules 5–6: STP & EtherChannel",
        "category": "module-group",
        "modules": [5, 6],
    },
    {
        "id": "srwe-block-7-9",
        "title": "Modules 7 – 9: Available and Reliable Networks (DHCPv4, DHCPv6 & FHRP)",
        "shortTitle": "Modules 7–9: DHCP & FHRP",
        "category": "module-group",
        "modules": [7, 8, 9],
    },
    {
        "id": "srwe-block-10-13",
        "title": "Modules 10 – 13: L2 Security and WLANs",
        "shortTitle": "Modules 10–13: L2 Security & WLANs",
        "category": "module-group",
        "modules": [10, 11, 12, 13],
    },
    {
        "id": "srwe-block-14-16",
        "title": "Modules 14 – 16: Routing Concepts and IP Static Routing",
        "shortTitle": "Modules 14–16: Static Routing",
        "category": "module-group",
        "modules": [14, 15, 16],
    },
]

QUESTION_START_RE = re.compile(r"^\s*(\d+)\.\s+(.+)", re.S)
CASE_LABEL_RE = re.compile(r"^\s*(Case\s+\d+(?:\s*\([^)]+\))?|Other\s+case)\s*:?\s*$", re.I)
TOPIC_MODULE_RE = re.compile(r"Topic\s+(\d+)\.\d+", re.I)

# Verified Cisco NetAcad SRWE v7.0 matching definitions for all 8 matching items on Course Final Exam
CURATED_MATCHING_OVERRIDES: dict[str, dict] = {
    "match the forwarding characteristic to its type": {
        "pairs": [
            ("appropriate for high performance computing applications", "cut-through"),
            ("error checking before forwarding", "store-and-forward"),
            ("forwarding process can begin after receiving the destination address", "cut-through"),
            ("forwarding process only begins after receiving the entire frame", "store-and-forward"),
            ("may forward invalid frames", "cut-through"),
            ("only forwards valid frames", "store-and-forward"),
        ],
        "distractors": [],
    },
    "match the link state to the interface and protocol status": {
        "pairs": [
            ("Layer 1 problem", "down/down"),
            ("Layer 2 problem", "up/down"),
            ("Disabled", "administratively down"),
            ("Operational", "up/up"),
        ],
        "distractors": [],
    },
    "match the description to the correct vlan type": {
        "pairs": [
            ("Native VLAN", "Carries untagged traffic"),
            (
                "Management VLAN",
                "An IP address and subnet mask are assigned to this VLAN, allowing the switch to be accessed by HTTP, Telnet, SSH, or SNMP",
            ),
            (
                "Default VLAN",
                "All switch ports are assigned to this VLAN after initial bootup of the switch",
            ),
            ("Data VLANs", "Configured to carry user generated traffic"),
        ],
        "distractors": [],
    },
    "match the step to each switch boot sequence description": {
        "pairs": [
            ("step 1", "execute POST"),
            ("step 2", "load the boot loader from ROM"),
            ("step 3", "perform low-level CPU initialization"),
            ("step 4", "flash file system initialization"),
            ("step 5", "load the IOS"),
            ("step 6", "transfer switch control to the IOS"),
        ],
        "distractors": ["enter global configuration mode"],
    },
    "match the purpose with its dhcp message type": {
        "pairs": [
            ("DHCPDISCOVER", "A message that is used to locate any available DHCP server on a network"),
            ("DHCPOFFER", "A message that is used to suggest a lease to a client"),
            (
                "DHCPREQUEST",
                "A message that is used to identify the explicit server and lease offer to accept",
            ),
            ("DHCPACK", "A message that is used to acknowledge that the lease is successful"),
        ],
        "distractors": ["DHCPNAK"],
    },
    "match each dhcp message type with its description": {
        "pairs": [
            ("a client initiating a message to find a DHCP server", "DHCPDISCOVER"),
            ("a DHCP server responding to the initial request by a client", "DHCPOFFER"),
            ("the client accepting the IP address provided by the DHCP server", "DHCPREQUEST"),
            ("the DHCP server confirming that the lease has been accepted", "DHCPACK"),
        ],
        "distractors": [],
    },
    "match the dhcp message types to the order of the dhcpv4 process": {
        "pairs": [
            ("Step 1", "DHCPDISCOVER"),
            ("Step 2", "DHCPOFFER"),
            ("Step 3", "DHCPREQUEST"),
            ("Step 4", "DHCPACK"),
        ],
        "distractors": ["DHCPREPLY", "DHCPINFORMATION-REQUEST"],
    },
    "match the step number to the sequence of stages that occur during the hsrp failover process": {
        "pairs": [
            ("Step 1", "The forwarding router fails."),
            ("Step 2", "The standby router stops seeing hello messages from the forwarding router."),
            (
                "Step 3",
                "The standby router assumes the role of the forwarding router using both the IP and MAC addresses of the virtual router.",
            ),
        ],
        "distractors": [],
    },
}


def clean_whitespace(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def block_for_module(mod_num: int) -> dict:
    for grp in MODULE_GROUPS:
        if mod_num in grp["modules"]:
            return grp
    return MODULE_GROUPS[0]


def extract_best_image_url(img: Tag, page_url: str) -> str | None:
    width_attr = img.get("width")
    if width_attr and str(width_attr).isdigit() and int(width_attr) <= 28:
        return None

    parent = img.parent
    if isinstance(parent, Tag) and parent.name == "a":
        href = parent.get("href", "")
        if "/wp-content/uploads/" in href and re.search(
            r"\.(png|jpe?g|gif|webp)(\?.*)?$", href, re.I
        ):
            return urljoin(page_url, href)

    best_url = None
    best_width = -1
    srcset = img.get("srcset") or img.get("data-srcset") or ""
    if srcset:
        for part in srcset.split(","):
            tokens = part.strip().split()
            if not tokens:
                continue
            u = tokens[0]
            w = 0
            if len(tokens) > 1 and tokens[1].endswith("w") and tokens[1][:-1].isdigit():
                w = int(tokens[1][:-1])
            if w > best_width and "/wp-content/uploads/" in u:
                best_width = w
                best_url = u

    if not best_url:
        raw_src = img.get("src") or img.get("data-lazy-src") or img.get("data-src") or ""
        if "/wp-content/uploads/" in raw_src:
            best_url = raw_src

    if not best_url:
        return None
    return urljoin(page_url, best_url)


def image_local_relpath(remote_url: str) -> tuple[str, Path]:
    parsed = urlparse(remote_url)
    ext = os.path.splitext(parsed.path)[1].lower()
    if ext not in (".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"):
        ext = ".png"
    digest = hashlib.sha1(remote_url.encode("utf-8")).hexdigest()[:14]
    base_slug = re.sub(
        r"[^a-zA-Z0-9_-]+", "-", os.path.splitext(os.path.basename(parsed.path))[0]
    )[:40].strip("-")
    filename = f"{base_slug}-{digest}{ext}" if base_slug else f"img-{digest}{ext}"
    return f"./images/questions/{filename}", IMAGES_DIR / filename


def strip_noise(container: Tag) -> None:
    for msg_div in list(container.select("p div.message_box")):
        top_p = msg_div.find_parent("p")
        if top_p:
            top_p.insert_after(msg_div.extract())

    noise_selectors = [
        "script",
        "style",
        "iframe",
        "ins",
        "noscript",
        ".fs-iai",
        ".topad",
        ".bottomad",
        ".ai-viewports",
        ".code-block",
        ".message_box.announce",
        ".wp-post-nav-shortcode",
        ".related-posts",
        ".post-navigation",
        "#ftwp-container",
        ".ca-copy-btn",
        ".cbc-copy-button",
        ".cbc-code-bar",
        "[id*='freestar']",
        "[id*='google_ads']",
        ".google-anno-skip",
        ".wpd-inline-icon-wrapper",
    ]
    for sel in noise_selectors:
        for node in container.select(sel):
            node.decompose()


def parse_table_element(tbl: Tag) -> dict | None:
    headers: list[str] = []
    rows: list[list[str]] = []
    thead = tbl.find("thead")
    if thead:
        headers = [
            clean_whitespace(th.get_text(" ", strip=True))
            for th in thead.find_all(["th", "td"])
        ]
    for tr in tbl.find_all("tr"):
        if thead and tr.find_parent("thead"):
            continue
        ths = tr.find_all("th")
        if ths and not headers and not rows:
            headers = [clean_whitespace(th.get_text(" ", strip=True)) for th in ths]
            continue
        cells = [
            clean_whitespace(td.get_text(" ", strip=True))
            for td in tr.find_all(["td", "th"])
        ]
        if any(cells):
            rows.append(cells)
    if not headers and not rows:
        return None
    return {"type": "table", "headers": headers, "rows": rows}


def is_red_correct(node: Tag) -> bool:
    if "correct_answer" in (node.get("class") or []):
        return True
    if node.select_one(".correct_answer"):
        return True
    for span in node.find_all(["span", "strong", "b", "font"]):
        style = (span.get("style") or "").lower().replace(" ", "")
        color_attr = (span.get("color") or "").lower()
        if any(
            c in style
            for c in ("color:#ff0000", "color:red", "color:rgb(255,0,0)", "color:#f00")
        ) or color_attr in ("red", "#ff0000"):
            return True
    return False


def infer_required_selections(prompt: str, correct_count: int) -> int:
    low = prompt.lower()
    if "choose two" in low or "select two" in low:
        return max(2, correct_count) if correct_count > 0 else 2
    if "choose three" in low or "select three" in low:
        return max(3, correct_count) if correct_count > 0 else 3
    if "choose four" in low or "select four" in low:
        return max(4, correct_count) if correct_count > 0 else 4
    return max(1, correct_count)


def parse_course_final(html: str, images_to_download: dict[str, Path]) -> list[dict]:
    soup = BeautifulSoup(html, "lxml")
    content = (
        soup.select_one("article .entry-content .thecontent")
        or soup.select_one(".thecontent")
        or soup.select_one(".entry-content")
    )
    if not content:
        raise RuntimeError("Could not locate .thecontent on CCNA 2 Final Exam page")

    strip_noise(content)
    children = [c for c in content.children if isinstance(c, Tag)]

    grouped: list[tuple[int, str, Tag, list[Tag]]] = []
    current_group: tuple[int, str, Tag, list[Tag]] | None = None

    for el in children:
        if el.name in ("p", "h4", "h5"):
            text_only = clean_whitespace(el.get_text(" ", strip=True))
            m = QUESTION_START_RE.match(text_only)
            if m and (el.find(["strong", "b"]) or el.name in ("h4", "h5")):
                if current_group:
                    grouped.append(current_group)
                q_num = int(m.group(1))
                q_prompt = clean_whitespace(m.group(2))
                current_group = (q_num, q_prompt, el, [])
                continue

        if current_group is not None:
            current_group[3].append(el)

    if current_group:
        grouped.append(current_group)

    parsed_questions: list[dict] = []

    for q_num, raw_prompt, head_el, tail_els in grouped:
        # Check if raw_prompt ends with inline "Case 7 (NEW):" (as on Q122)
        initial_case_label: str | None = None
        m_inline_case = re.search(r"\b(Case\s+\d+(?:\s*\([^)]+\))?)\s*:?\s*$", raw_prompt, re.I)
        base_prompt = raw_prompt
        if m_inline_case:
            initial_case_label = m_inline_case.group(1).strip()
            base_prompt = raw_prompt[: m_inline_case.start()].strip()

        ordered_prompt_blocks: list[dict] = []
        prompt_images_only: list[dict] = []
        explanation_texts: list[str] = []
        explanation_blocks: list[dict] = []
        option_variants: list[tuple[str | None, Tag]] = []
        current_case_label = initial_case_label

        def register_img(img_tag: Tag) -> dict | None:
            remote = extract_best_image_url(img_tag, COURSE_FINAL_URL)
            if not remote:
                return None
            rel_path, disk_path = image_local_relpath(remote)
            images_to_download[remote] = disk_path
            alt_txt = (
                clean_whitespace(img_tag.get("alt") or "")
                or f"CCNA 2 SRWE Q{q_num} Topology Exhibit"
            )
            return {
                "type": "image",
                "src": rel_path,
                "alt": alt_txt,
                "originalUrl": remote,
            }

        for img in head_el.find_all("img"):
            b = register_img(img)
            if b:
                ordered_prompt_blocks.append(b)
                prompt_images_only.append(b)

        for el in tail_els:
            cls = el.get("class") or []

            # Explanation box
            if el.name == "div" and "message_box" in cls:
                for sub in el.children:
                    if not isinstance(sub, Tag):
                        continue
                    if sub.name == "table":
                        tb = parse_table_element(sub)
                        if tb:
                            explanation_blocks.append(tb)
                    elif sub.name == "pre" or sub.find("pre"):
                        pre_tag = sub if sub.name == "pre" else sub.find("pre")
                        code_txt = pre_tag.get_text("\n", strip=True) if pre_tag else ""
                        if code_txt:
                            explanation_blocks.append({"type": "code", "code": code_txt})
                    else:
                        for img in sub.find_all("img"):
                            b = register_img(img)
                            if b:
                                explanation_blocks.append(b)
                        t = clean_whitespace(sub.get_text(" ", strip=True))
                        t = re.sub(r"^Explanation\s*:?\s*", "", t, flags=re.I).strip()
                        if t:
                            explanation_texts.append(t)
                if not explanation_texts and not explanation_blocks:
                    raw_exp = clean_whitespace(el.get_text(" ", strip=True))
                    raw_exp = re.sub(r"^Explanation\s*:?\s*", "", raw_exp, flags=re.I).strip()
                    if raw_exp:
                        explanation_texts.append(raw_exp)
                continue

            # Option ULs (supports multiple Case 1..Case N variants!)
            if el.name in ("ul", "ol"):
                lis = el.find_all("li", recursive=False)
                if lis:
                    option_variants.append((current_case_label, el))
                    current_case_label = None
                    continue

            # Code wrapper (<pre> or <div class="cbc-code-wrapper"><pre>...)
            if el.name == "pre" or "cbc-code-wrapper" in cls or el.find("pre"):
                pre_node = el if el.name == "pre" else el.find("pre")
                if pre_node:
                    code_str = pre_node.get_text("\n", strip=True)
                    if code_str:
                        ordered_prompt_blocks.append({"type": "code", "code": code_str})
                continue

            # Table outside message_box
            if el.name == "table":
                tb = parse_table_element(el)
                if tb:
                    explanation_blocks.append(tb)
                continue

            # Images inside <p> or <div class="wp-caption">
            imgs = el.find_all("img")
            if imgs:
                for img in imgs:
                    b = register_img(img)
                    if b:
                        ordered_prompt_blocks.append(b)
                        prompt_images_only.append(b)
                continue

            # Paragraph text (could be "Case 2:" or follow-up question line like "What is the purpose of this command?")
            if el.name == "p":
                p_txt = clean_whitespace(el.get_text(" ", strip=True))
                if not p_txt:
                    continue
                m_case = CASE_LABEL_RE.match(p_txt)
                if m_case:
                    current_case_label = m_case.group(1).strip()
                else:
                    ordered_prompt_blocks.append({"type": "text", "text": p_txt})

        # Extract NetAcad module number from "Topic M.X.Y"
        joined_exp = "\n\n".join(explanation_texts)
        m_mod = TOPIC_MODULE_RE.search(joined_exp)
        mod_num = int(m_mod.group(1)) if m_mod else 1
        grp = block_for_module(mod_num)

        # Case A: Matching question (no <ul> options)
        if not option_variants:
            low_prompt = base_prompt.lower()
            matched_cfg = None
            for key_sub, cfg in CURATED_MATCHING_OVERRIDES.items():
                if key_sub in low_prompt:
                    matched_cfg = cfg
                    break
            if not matched_cfg:
                raise RuntimeError(f"Unhandled non-UL question Q{q_num}: {base_prompt}")

            q_id = f"ccna2-q{q_num}"
            matching_pairs = [
                {"id": f"{q_id}-pair-{i + 1}", "prompt": l_val, "target": r_val}
                for i, (l_val, r_val) in enumerate(matched_cfg["pairs"])
            ]
            # Move solved matching screenshots out of prompt blocks into explanationBlocks so they don't spoil the answer!
            non_img_prompt_blocks = [b for b in ordered_prompt_blocks if b["type"] != "image"]
            final_exp_blocks = prompt_images_only + explanation_blocks

            parsed_questions.append(
                {
                    "id": q_id,
                    "examId": grp["id"],
                    "examTitle": grp["title"],
                    "shortExamTitle": f"Mod {mod_num} • {grp['shortTitle']}",
                    "modules": [mod_num],
                    "numberInExam": q_num,
                    "type": "matching",
                    "requiredSelections": len(matching_pairs),
                    "prompt": base_prompt,
                    "blocks": non_img_prompt_blocks,
                    "options": [],
                    "matchingPairs": matching_pairs,
                    **(
                        {"matchingDistractors": matched_cfg["distractors"]}
                        if matched_cfg["distractors"]
                        else {}
                    ),
                    **({"explanation": joined_exp} if joined_exp else {}),
                    **({"explanationBlocks": final_exp_blocks} if final_exp_blocks else {}),
                    "sourceUrl": COURSE_FINAL_URL,
                }
            )
            continue

        # Case B: Single-variant or Multi-Case MCQ
        total_variants = len(option_variants)
        for v_idx, (case_lbl, ul_el) in enumerate(option_variants):
            if total_variants > 1:
                effective_case = case_lbl or f"Case {v_idx + 1}"
                q_id = f"ccna2-q{q_num}-v{v_idx + 1}"
                display_prompt = f"{base_prompt} [{effective_case}]"
            else:
                q_id = f"ccna2-q{q_num}"
                display_prompt = base_prompt

            lis = ul_el.find_all("li", recursive=False)
            opts: list[dict] = []
            for opt_i, li in enumerate(lis):
                opt_img_src = None
                li_img = li.find("img")
                if li_img:
                    b = register_img(li_img)
                    if b:
                        opt_img_src = b["src"]
                opt_text = clean_whitespace(li.get_text(" ", strip=True))
                opts.append(
                    {
                        "id": f"{q_id}-opt-{opt_i + 1}",
                        "text": opt_text,
                        **({"image": opt_img_src} if opt_img_src else {}),
                        "isCorrect": is_red_correct(li),
                    }
                )

            correct_cnt = sum(1 for o in opts if o["isCorrect"])
            if correct_cnt == 0:
                raise RuntimeError(f"Zero correct options in {q_id}: {display_prompt}")
            req_sel = infer_required_selections(base_prompt, correct_cnt)
            q_type = "multiple" if req_sel > 1 else "single"

            parsed_questions.append(
                {
                    "id": q_id,
                    "examId": grp["id"],
                    "examTitle": grp["title"],
                    "shortExamTitle": f"Mod {mod_num} • {grp['shortTitle']}",
                    "modules": [mod_num],
                    "numberInExam": q_num,
                    "type": q_type,
                    "requiredSelections": req_sel,
                    "prompt": display_prompt,
                    "blocks": ordered_prompt_blocks,
                    "options": opts,
                    **({"explanation": joined_exp} if joined_exp else {}),
                    **({"explanationBlocks": explanation_blocks} if explanation_blocks else {}),
                    "sourceUrl": COURSE_FINAL_URL,
                }
            )

    return parsed_questions


def download_single_image(item: tuple[str, Path]) -> tuple[str, bool]:
    url, dest = item
    for _ in range(3):
        try:
            r = requests.get(url, headers=HEADERS, timeout=25)
            if r.status_code == 200 and len(r.content) > 100:
                dest.write_bytes(r.content)
                return url, True
        except Exception:
            pass
    return url, False


def main() -> None:
    # Clean previous images so ONLY CCNA 2 Course Final Exam images are bundled
    if IMAGES_DIR.exists():
        shutil.rmtree(IMAGES_DIR)
    IMAGES_DIR.mkdir(parents=True, exist_ok=True)
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    print(f"Fetching official CCNA 2 v7.0 Course Final Exam: {COURSE_FINAL_URL}")
    resp = requests.get(COURSE_FINAL_URL, headers=HEADERS, timeout=30)
    resp.raise_for_status()

    images_to_download: dict[str, Path] = {}
    questions = parse_course_final(resp.text, images_to_download)

    print(f"Parsed {len(questions)} official CCNA 2 SRWE questions.")
    print(f"Downloading {len(images_to_download)} high-resolution exhibit images...")

    ok_imgs = 0
    failed_imgs: list[str] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        for url, ok in pool.map(download_single_image, list(images_to_download.items())):
            if ok:
                ok_imgs += 1
            else:
                failed_imgs.append(url)

    if failed_imgs:
        raise RuntimeError(f"Failed to download images: {failed_imgs}")

    # Build ExamSourceMeta per NetAcad Module Group (1–4, 5–6, 7–9, 10–13, 14–16)
    exams_meta = []
    for grp in MODULE_GROUPS:
        grp_qs = [q for q in questions if q["examId"] == grp["id"]]
        img_cnt = sum(
            len([b for b in q["blocks"] if b["type"] == "image"])
            + len([b for b in q.get("explanationBlocks", []) if b["type"] == "image"])
            + len([o for o in q["options"] if o.get("image")])
            for q in grp_qs
        )
        exams_meta.append(
            {
                "id": grp["id"],
                "title": grp["title"],
                "shortTitle": grp["shortTitle"],
                "category": grp["category"],
                "modules": grp["modules"],
                "url": COURSE_FINAL_URL,
                "questionCount": len(grp_qs),
                "imageCount": img_cnt,
            }
        )
        print(f"  {grp['shortTitle']:34s}: {len(grp_qs):3d} Qs, {img_cnt:2d} exhibits")

    payload = {
        "generatedAt": "2026-12-06T18:22:00Z",
        "courseTitle": "Cisco NetAcad CCNA 2 v7.0 — Switching, Routing, and Wireless Essentials (SRWE)",
        "totalQuestions": len(questions),
        "totalImages": ok_imgs,
        "exams": exams_meta,
        "questions": questions,
    }

    out_file = DATA_DIR / "question-bank.json"
    out_file.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nVerified 100%: {len(questions)} questions, {ok_imgs}/{len(images_to_download)} images -> {out_file}")


if __name__ == "__main__":
    main()
