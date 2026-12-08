
// COMMON IP FUNCTIONS

function getIP(ip) {
    const parts = ip.trim().split(".");

    if (parts.length !== 4 ||
        parts.some(p => !/^\d+$/.test(p) ||
        Number(p) > 255)) {
        throw new Error("Enter a valid IPv4 address.");
    }

    return parts.reduce(
        (value, part) => value * 256n + BigInt(part), 0n
    );
}

function toIP(number) {
    return [
        Number((number >> 24n) & 255n),
        Number((number >> 16n) & 255n),
        Number((number >> 8n) & 255n),
        Number(number & 255n)
    ].join(".");
}

function getPrefix(value) {
    const prefix = Number(value);

    if (value === "" || !Number.isInteger(prefix) ||
        prefix < 0 || prefix > 32) {
        throw new Error("Prefix must be between 0 and 32.");
    }

    return prefix;
}

function networkInfo(ip, prefix) {
    const address = getIP(ip);
    const mask = prefix === 0 ? 0n :
        ((0xFFFFFFFFn << BigInt(32 - prefix)) & 0xFFFFFFFFn);

    const network = address & mask;
    const broadcast = network | (0xFFFFFFFFn ^ mask);

    return {
        network,
        broadcast,
        mask,
        total: 1n << BigInt(32 - prefix),
        subnetMask: toIP(mask),
        networkIP: toIP(network),
        broadcastIP: toIP(broadcast)
    };
}

function showError(id, error) {
    document.getElementById(id).innerHTML =
        `<p class="error">${error.message}</p>`;
}

let history = [];

function addHistory(message) {
    history.unshift(message);
    history = history.slice(0, 10);

    document.getElementById("historyList").innerHTML =
        history.map(item =>
            `<div class="history-item">${item}</div>`
        ).join("");
}


// DASHBOARD NAVIGATION

document.querySelectorAll(".tool-card").forEach(card => {
    card.addEventListener("click", () => {
        document.querySelectorAll(".tool-panel").forEach(panel =>
            panel.classList.remove("active")
        );

        document.getElementById(card.dataset.tool)
            .classList.add("active");

        document.querySelector(".dashboard")
            .scrollIntoView({ behavior: "smooth" });
    });
});

document.querySelectorAll(".back-button").forEach(button => {
    button.addEventListener("click", () => {
        document.querySelectorAll(".tool-panel").forEach(panel =>
            panel.classList.remove("active")
        );

        document.querySelector(".dashboard")
            .scrollIntoView({ behavior: "smooth" });
    });
});


// 1. IPv4 CALCULATOR

document.getElementById("calculateIPv4").addEventListener("click", () => {
    try {
        const ip = document.getElementById("ip").value;
        const prefix = getPrefix(document.getElementById("prefix").value);
        const info = networkInfo(ip, prefix);

        let firstHost = "Not applicable";
        let lastHost = "Not applicable";
        let usable = 0n;

        if (prefix <= 30) {
            firstHost = toIP(info.network + 1n);
            lastHost = toIP(info.broadcast - 1n);
            usable = info.total - 2n;
        } else if (prefix === 31) {
            firstHost = toIP(info.network);
            lastHost = toIP(info.broadcast);
            usable = 2n;
        } else {
            firstHost = toIP(info.network);
            lastHost = toIP(info.network);
            usable = 1n;
        }

        document.getElementById("ipv4Result").innerHTML = `
            <h3>Calculation Results</h3>
            <p><b>IP Address:</b> ${ip}</p>
            <p><b>CIDR Prefix:</b> /${prefix}</p>
            <p><b>Subnet Mask:</b> ${info.subnetMask}</p>
            <p><b>Network Address:</b> ${info.networkIP}</p>
            <p><b>Broadcast Address:</b> ${info.broadcastIP}</p>
            <p><b>First Usable IP:</b> ${firstHost}</p>
            <p><b>Last Usable IP:</b> ${lastHost}</p>
            <p><b>Total Addresses:</b> ${info.total}</p>
            <p><b>Usable Hosts:</b> ${usable}</p>
        `;

        addHistory(`IPv4: ${ip}/${prefix}`);
    } catch (error) {
        showError("ipv4Result", error);
    }
});


// 2. SUBNETTING CALCULATOR

document.getElementById("calculateSubnet").addEventListener("click", () => {
    try {
        const ip = document.getElementById("subnetIP").value;
        const prefix = getPrefix(
            document.getElementById("subnetPrefix").value
        );

        const count = Number(
            document.getElementById("subnetCount").value
        );

        if (!Number.isInteger(count) || count < 1 || count > 256) {
            throw new Error("Enter a number of subnets from 1 to 256.");
        }

        const parent = networkInfo(ip, prefix);
        const bits = Math.ceil(Math.log2(count));
        const newPrefix = prefix + bits;

        if (newPrefix > 32) {
            throw new Error("Not enough addresses to create these subnets.");
        }

        const blockSize = 1n << BigInt(32 - newPrefix);
        let output = `
            <h3>Subnetting Results</h3>
            <p><b>Original Network:</b> ${parent.networkIP}/${prefix}</p>
            <p><b>New Prefix:</b> /${newPrefix}</p>
            <p><b>Subnet Mask:</b> ${toIP(
                networkInfo("0.0.0.0", newPrefix).mask
            )}</p>
            <p><b>Number of Subnets:</b> ${count}</p>
            <table>
                <tr>
                    <th>Subnet</th>
                    <th>Network</th>
                    <th>First Host</th>
                    <th>Last Host</th>
                    <th>Broadcast</th>
                </tr>
        `;

        for (let i = 0; i < count; i++) {
            const start = parent.network + BigInt(i) * blockSize;
            const end = start + blockSize - 1n;

            const first = newPrefix <= 30 ? toIP(start + 1n) : "N/A";
            const last = newPrefix <= 30 ? toIP(end - 1n) : "N/A";

            output += `
                <tr>
                    <td>${i + 1}</td>
                    <td>${toIP(start)}</td>
                    <td>${first}</td>
                    <td>${last}</td>
                    <td>${toIP(end)}</td>
                </tr>
            `;
        }

        output += "</table>";

        document.getElementById("subnetResult").innerHTML = output;
        addHistory(`Subnetting: ${parent.networkIP}/${prefix}`);
    } catch (error) {
        showError("subnetResult", error);
    }
});


// 3. VLSM CALCULATOR

document.getElementById("calculateVLSM").addEventListener("click", () => {
    try {
        const ip = document.getElementById("vlsmIP").value;
        const prefix = getPrefix(
            document.getElementById("vlsmPrefix").value
        );

        const hostText = document.getElementById("vlsmHosts").value;

        const hosts = hostText.split(",").map(value => Number(value.trim()));

        if (!hostText.trim() || hosts.some(h =>
            !Number.isInteger(h) || h < 1)) {
            throw new Error("Enter valid host requirements separated by commas.");
        }

        const parent = networkInfo(ip, prefix);

        const sorted = [...hosts].sort((a, b) => b - a);
        let current = parent.network;

        let output = `
            <h3>VLSM Allocation Results</h3>
            <table>
                <tr>
                    <th>Hosts Needed</th>
                    <th>Network</th>
                    <th>Prefix</th>
                    <th>First Host</th>
                    <th>Last Host</th>
                    <th>Broadcast</th>
                </tr>
        `;

        for (const host of sorted) {
            const required = BigInt(host + 2);
            const bits = Math.ceil(Math.log2(Number(required)));
            const newPrefix = 32 - bits;

            if (newPrefix < prefix) {
                throw new Error("Host requirements exceed available network space.");
            }

            const blockSize = 1n << BigInt(32 - newPrefix);

            current = ((current + blockSize - 1n) / blockSize) * blockSize;

            const end = current + blockSize - 1n;

            if (end > parent.broadcast) {
                throw new Error("Not enough addresses for all host requirements.");
            }

            output += `
                <tr>
                    <td>${host}</td>
                    <td>${toIP(current)}</td>
                    <td>/${newPrefix}</td>
                    <td>${toIP(current + 1n)}</td>
                    <td>${toIP(end - 1n)}</td>
                    <td>${toIP(end)}</td>
                </tr>
            `;

            current = end + 1n;
        }

        output += "</table>";

        document.getElementById("vlsmResult").innerHTML = output;
        addHistory(`VLSM: ${parent.networkIP}/${prefix}`);
    } catch (error) {
        showError("vlsmResult", error);
    }
});


// 4. BINARY CONVERTER

document.getElementById("convertBinary").addEventListener("click", () => {
    try {
        const ip = document.getElementById("binaryIP").value;
        const parts = ip.split(".");

        getIP(ip);

        const binary = parts.map(part =>
            Number(part).toString(2).padStart(8, "0")
        );

        document.getElementById("binaryResult").innerHTML = `
            <h3>Binary Conversion</h3>
            <p><b>IP Address:</b> ${ip}</p>
            <p><b>Binary Address:</b></p>
            <p>${binary.join(" . ")}</p>
            <p><b>32-bit Binary:</b></p>
            <p>${binary.join("")}</p>
        `;

        addHistory(`Binary Conversion: ${ip}`);
    } catch (error) {
        showError("binaryResult", error);
    }
});


// 5. IP CLASS IDENTIFIER

document.getElementById("identifyClass").addEventListener("click", () => {
    try {
        const ip = document.getElementById("classIP").value;
        const parts = ip.split(".");

        getIP(ip);

        const first = Number(parts[0]);

        let ipClass;
        let defaultMask;

        if (first >= 1 && first <= 126) {
            ipClass = "Class A";
            defaultMask = "255.0.0.0";
        } else if (first === 127) {
            ipClass = "Loopback";
            defaultMask = "Not applicable";
        } else if (first >= 128 && first <= 191) {
            ipClass = "Class B";
            defaultMask = "255.255.0.0";
        } else if (first >= 192 && first <= 223) {
            ipClass = "Class C";
            defaultMask = "255.255.255.0";
        } else if (first >= 224 && first <= 239) {
            ipClass = "Class D";
            defaultMask = "Not applicable";
        } else {
            ipClass = "Class E";
            defaultMask = "Not applicable";
        }

        const privateIP =
            (first === 10) ||
            (first === 172 && Number(parts[1]) >= 16 && Number(parts[1]) <= 31) ||
            (first === 192 && Number(parts[1]) === 168);

        document.getElementById("classResult").innerHTML = `
            <h3>IP Classification Results</h3>
            <p><b>IP Address:</b> ${ip}</p>
            <p><b>IP Class:</b> ${ipClass}</p>
            <p><b>Default Subnet Mask:</b> ${defaultMask}</p>
            <p><b>Address Type:</b> ${privateIP ? "Private" : "Not in the standard private ranges"}</p>
        `;

        addHistory(`IP Class: ${ip}`);
    } catch (error) {
        showError("classResult", error);
    }
});


// 6. NETWORK VISUALIZER

document.getElementById("visualizeNetwork").addEventListener("click", () => {
    try {
        const ip = document.getElementById("visualIP").value;
        const prefix = getPrefix(
            document.getElementById("visualPrefix").value
        );

        const info = networkInfo(ip, prefix);

        const usable = prefix <= 30
            ? info.total - 2n
            : prefix === 31 ? 2n : 1n;

        document.getElementById("visualResult").innerHTML = `
            <h3>Network Structure</h3>

            <div style="text-align:center;padding:10px;">
                <div style="background:#494c91;color:white;padding:15px;border-radius:8px;">
                    <b>NETWORK</b><br>
                    ${info.networkIP}/${prefix}
                </div>

                <div style="font-size:25px;">↓</div>

                <div style="background:#e3e4f3;padding:15px;border-radius:8px;">
                    <b>SUBNET</b><br>
                    ${info.subnetMask}
                </div>

                <div style="font-size:25px;">↓</div>

                <div style="background:#e8f0ff;padding:15px;border-radius:8px;">
                    <b>AVAILABLE HOSTS</b><br>
                    ${usable}
                </div>
            </div>

            <p><b>Network Address:</b> ${info.networkIP}</p>
            <p><b>Broadcast Address:</b> ${info.broadcastIP}</p>
            <p><b>Total Addresses:</b> ${info.total}</p>
            <p><b>Usable Hosts:</b> ${usable}</p>
        `;

        addHistory(`Network Visualizer: ${info.networkIP}/${prefix}`);
    } catch (error) {
        showError("visualResult", error);
    }
});


// CLEAR HISTORY

document.getElementById("clearHistory").addEventListener("click", () => {
    history = [];
    document.getElementById("historyList").innerHTML =
        "No calculations yet.";
});
