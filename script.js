document.addEventListener('DOMContentLoaded', () => {
    const searchDorkInput = document.getElementById('searchDork');
    const numPagesInput = document.getElementById('numPages');
    const startButton = document.getElementById('startButton');
    const stopButton = document.getElementById('stopButton');
    const statusDiv = document.getElementById('status');
    const scrapedDataOutput = document.getElementById('scrapedDataOutput');

    let isScraping = false;
    let accumulatedData = "";
    let currentPage = 1;
    let userRequestedPages = 0;
    const FALLBACK_MAX_PAGES = 10;
    let scrapingIntervalId = null;
    let currentDork = "";

    function getEffectiveMaxPages() {
        if (userRequestedPages > 0) {
            return userRequestedPages;
        }
        return FALLBACK_MAX_PAGES;
    }

    function updateUI(scrapingState, message = "Ready.") {
        isScraping = scrapingState;
        if (statusDiv) statusDiv.textContent = message;
        if (startButton) startButton.disabled = isScraping;
        if (stopButton) stopButton.disabled = !isScraping;
        if (searchDorkInput) searchDorkInput.disabled = isScraping;
        if (numPagesInput) numPagesInput.disabled = isScraping;
    }

    function downloadTextFile(filename, text) {
        if (!text.trim()) {
            statusDiv.textContent = "No data to download.";
            console.log("No data to download.");
            return;
        }
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        console.log("Download initiated for:", filename);
    }

    function simulateScraping() {
        const effectiveMaxPages = getEffectiveMaxPages();
        if (currentPage > effectiveMaxPages) {
            finishScraping(`Simulation: Max ${effectiveMaxPages} pages reached.`);
            return;
        }

        const pageData = `Simulated data for dork "${currentDork}" - Page ${currentPage}\nLorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.\n\n`;
        
        accumulatedData += `\n\n--- Page ${currentPage} ---\n\n${pageData}`;
        scrapedDataOutput.value += `${scrapedDataOutput.value ? '\n' : ''}--- Page ${currentPage} ---\n${pageData}`;
        scrapedDataOutput.scrollTop = scrapedDataOutput.scrollHeight;

        updateUI(true, `Simulating page ${currentPage} of ${effectiveMaxPages}...`);
        currentPage++;
    }

    function startScrapingLogic() {
        currentDork = searchDorkInput.value.trim();
        userRequestedPages = parseInt(numPagesInput.value, 10);

        if (!currentDork) {
            updateUI(false, 'Please enter a search dork.');
            return;
        }

        accumulatedData = "";
        currentPage = 1;
        scrapedDataOutput.value = ""; // Clear previous data
        
        const effectiveLimit = getEffectiveMaxPages();
        const limitText = userRequestedPages === 0 ? `default limit of ${FALLBACK_MAX_PAGES}` : `${effectiveLimit}`;
        updateUI(true, `Initializing simulation... Max ${limitText} page(s) for "${currentDork}".`);

        // --- SIMULATION ---
        // In a real application, you would make an API call to your backend here.
        // Example: fetch('/api/scrape', { method: 'POST', body: JSON.stringify({ dork: currentDork, maxPages: userRequestedPages }) })
        // And then handle responses, possibly streaming data.
        
        console.log(`Starting simulation for dork: "${currentDork}", max pages: ${effectiveLimit}`);
        scrapingIntervalId = setInterval(simulateScraping, 1500); // Simulate page load/scrape every 1.5 seconds
    }

    function finishScraping(reasonMessage) {
        if (scrapingIntervalId) {
            clearInterval(scrapingIntervalId);
            scrapingIntervalId = null;
        }

        let finalStatus = reasonMessage;
        if (accumulatedData.trim()) {
            downloadTextFile(`Simulated_Scraped_Google_Data_${currentDork.replace(/[^a-zA-Z0-9]/g, '_')}.txt`, accumulatedData);
            finalStatus = `${reasonMessage} Simulated data downloaded.`;
        } else {
            finalStatus = `${reasonMessage} No new data to download.`;
        }
        
        updateUI(false, finalStatus);
        // accumulatedData = ""; // Keep data in textarea until next scrape
        currentPage = 1;
        userRequestedPages = 0; // Reset for next potential run
        console.log("Simulation finished:", reasonMessage);
    }

    startButton.addEventListener('click', () => {
        console.log("Start button clicked");
        startScrapingLogic();
    });

    stopButton.addEventListener('click', () => {
        console.log("Stop button clicked");
        if (isScraping || scrapingIntervalId) {
            finishScraping("Simulation stopped manually.");
        } else {
            updateUI(false, "Not actively simulating.");
        }
    });

    // Initial UI state
    updateUI(false, "Ready. Enter a dork and click Start.");
});