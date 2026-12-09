import { getContext } from "../../../extensions.js";
import { eventSource, event_types } from "../../../events.js";

const EXTENSION_ID = "dynamic-status-system";
const STORE_NAMESPACE = "dss";
const STORE_KEY = "chat-state-v1";

const DEFAULT_STATE = {
    schemaVersion: 1,
    revision: 0,
    activeCharacters: [],
    characters: {},
    commits: [],
    settings: {
        enabled: true,
        defaultCollapsed: false,
        maxDynamicEntries: 30,
    },
};

let panel;
let statusNode;
let detailsNode;
let isBusy = false;

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function getHostApi() {
    return window.__TAURITAVERN__?.api ?? null;
}

async function getChatStore() {
    const api = getHostApi();
    if (!api?.chat?.current?.handle) {
        throw new Error("未检测到 TauriTavern Chat API。");
    }
    const handle = api.chat.current.handle();
    if (!handle?.store?.getJson || !handle?.store?.setJson) {
        throw new Error("当前宿主未提供 per-chat JSON 存储接口。");
    }
    return handle.store;
}

async function loadState() {
    const store = await getChatStore();

    // TauriTavern provides tryGetJson specifically for optional entries.
    // Do not call getJson for a new chat: the missing-key rejection can
    // surface as a backend error notification even if JavaScript catches it.
    if (typeof store.tryGetJson !== "function") {
        throw new Error("当前 TauriTavern 未提供 tryGetJson；请更新 DSS 宿主适配。");
    }

    const result = await store.tryGetJson({
        namespace: STORE_NAMESPACE,
        key: STORE_KEY,
    });

    if (!result?.found) {
        const initialState = clone(DEFAULT_STATE);
        await store.setJson({
            namespace: STORE_NAMESPACE,
            key: STORE_KEY,
            value: initialState,
        });
        return initialState;
    }

    const value = result.value;
    return value && value.schemaVersion === 1 ? value : clone(DEFAULT_STATE);
}

async function saveState(state) {
    const store = await getChatStore();
    await store.setJson({
        namespace: STORE_NAMESPACE,
        key: STORE_KEY,
        value: state,
    });
}

function setStatus(message, isError = false) {
    if (!statusNode) return;
    statusNode.textContent = message;
    statusNode.dataset.error = isError ? "true" : "false";
}

function renderState(state) {
    if (!detailsNode) return;
    detailsNode.replaceChildren();

    const count = Object.keys(state.characters ?? {}).length;
    const summary = document.createElement("p");
    summary.className = "dss-summary";
    summary.textContent = count
        ? `已保存 ${count} 个角色的状态数据。`
        : "当前聊天还没有角色状态。";
    detailsNode.append(summary);

    const hint = document.createElement("p");
    hint.className = "dss-hint";
    hint.textContent = "这是 DSS 0.1.0 安装验证版。状态标签解析和自动更新将在后续版本加入。";
    detailsNode.append(hint);
}

async function refresh() {
    if (isBusy) return;
    isBusy = true;
    setStatus("正在读取当前聊天的数据…");
    try {
        const state = await loadState();
        renderState(state);
        setStatus("DSS 已加载 · 当前聊天存储正常");
    } catch (error) {
        console.error("[DSS] refresh failed", error);
        setStatus(error?.message || "读取状态失败", true);
    } finally {
        isBusy = false;
    }
}

async function runStorageTest() {
    if (isBusy) return;
    isBusy = true;
    setStatus("正在测试当前聊天的独立存储…");
    try {
        const state = await loadState();
        state.revision = Number(state.revision || 0) + 1;
        state.lastStorageTestAt = new Date().toISOString();
        await saveState(state);
        const check = await loadState();
        if (check.revision !== state.revision) {
            throw new Error("写入后读取校验不一致。");
        }
        renderState(check);
        setStatus("存储测试通过：写入和读取均正常。");
    } catch (error) {
        console.error("[DSS] storage test failed", error);
        setStatus(error?.message || "存储测试失败", true);
    } finally {
        isBusy = false;
    }
}

function createPanel() {
    if (panel) return;

    panel = document.createElement("section");
    panel.id = "dss-extension-panel";
    panel.className = "dss-panel";

    const header = document.createElement("div");
    header.className = "dss-header";

    const title = document.createElement("strong");
    title.textContent = "DSS 动态状态栏";

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "dss-toggle";
    toggle.textContent = "收起";
    toggle.addEventListener("click", () => {
        const collapsed = panel.classList.toggle("dss-collapsed");
        toggle.textContent = collapsed ? "展开" : "收起";
    });

    header.append(title, toggle);

    statusNode = document.createElement("p");
    statusNode.className = "dss-status";
    statusNode.setAttribute("role", "status");
    statusNode.textContent = "正在启动…";

    detailsNode = document.createElement("div");
    detailsNode.className = "dss-details";

    const actions = document.createElement("div");
    actions.className = "dss-actions";

    const refreshButton = document.createElement("button");
    refreshButton.type = "button";
    refreshButton.textContent = "刷新状态";
    refreshButton.addEventListener("click", refresh);

    const testButton = document.createElement("button");
    testButton.type = "button";
    testButton.textContent = "测试存储";
    testButton.addEventListener("click", runStorageTest);

    actions.append(refreshButton, testButton);
    panel.append(header, statusNode, detailsNode, actions);

    const target = document.querySelector("#extensions_settings2")
        || document.querySelector("#extensions_settings")
        || document.body;
    target.append(panel);
}

async function onChatChanged() {
    await refresh();
}

async function init() {
    const host = window.__TAURITAVERN__;
    if (!host) {
        console.warn("[DSS] TauriTavern host API not detected.");
    } else {
        await (host.ready ?? window.__TAURITAVERN_MAIN_READY__);
    }

    createPanel();
    await refresh();

    eventSource.on(event_types.CHAT_CHANGED, onChatChanged);
    eventSource.on(event_types.CHAT_LOADED, onChatChanged);
}

jQuery(async () => {
    try {
        await init();
    } catch (error) {
        console.error("[DSS] initialization failed", error);
        createPanel();
        setStatus(error?.message || "DSS 初始化失败", true);
    }
});
