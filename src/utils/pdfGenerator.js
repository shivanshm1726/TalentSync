const puppeteer = require('puppeteer');
const Handlebars = require('handlebars');

/**
 * Returns CSS based on the template name to style the resume dynamically.
 */
function getTemplateCSS(templateName) {
    let fontPrimary = 'Arial, sans-serif';
    let fontHeader = 'Arial, sans-serif';
    let colorPrimary = '#000000';
    let colorSecondary = '#333333';
    let headerAlignment = 'left';
    let sectionDivider = 'border-bottom: 2px solid #000;';

    if (templateName.includes('Executive')) {
        fontPrimary = 'Georgia, serif';
        fontHeader = 'Georgia, serif';
        headerAlignment = 'center';
        sectionDivider = 'border-bottom: 1px solid #666; padding-bottom: 4px;';
        colorPrimary = '#111';
    } else if (templateName.includes('Creative')) {
        fontPrimary = '"Segoe UI", Roboto, Helvetica, Arial, sans-serif';
        fontHeader = '"Segoe UI Black", Impact, sans-serif';
        colorPrimary = '#2c3e50';
        colorSecondary = '#e74c3c'; // Splash of color
        sectionDivider = 'border-bottom: 3px solid #e74c3c;';
    } else if (templateName.includes('Academic')) {
        fontPrimary = '"Times New Roman", Times, serif';
        fontHeader = '"Times New Roman", Times, serif';
        colorPrimary = '#000';
        sectionDivider = 'border-bottom: 1px dotted #000;';
    }

    return `
        @page { size: A4 portrait; margin: 0; }
        body {
            font-family: ${fontPrimary};
            color: ${colorPrimary};
            margin: 0;
            padding: 0;
            background: #fff;
            box-sizing: border-box;
            width: 210mm;
            /* Force exact 1 page constraints if 1 page selected; scale if needed */
            font-size: 10.5pt;
            line-height: 1.35;
        }
        .page {
            padding: 15mm 15mm;
            width: 100%;
            height: 100%;
            box-sizing: border-box;
            overflow: hidden;
        }
        .header {
            text-align: ${headerAlignment};
            margin-bottom: 5mm;
        }
        .header h1 {
            font-family: ${fontHeader};
            font-size: 24pt;
            margin: 0 0 5px 0;
            color: ${colorPrimary};
            text-transform: uppercase;
            letter-spacing: 1px;
        }
        .header .contact {
            font-size: 10pt;
            color: ${colorSecondary};
        }
        .section {
            margin-bottom: 4mm;
        }
        .section-title {
            font-family: ${fontHeader};
            font-size: 12pt;
            font-weight: bold;
            text-transform: uppercase;
            color: ${colorSecondary};
            ${sectionDivider}
            margin-bottom: 3mm;
            margin-top: 0;
        }
        .item {
            margin-bottom: 3mm;
        }
        .item-header {
            display: flex;
            justify-content: space-between;
            align-items: baseline;
            margin-bottom: 2px;
        }
        .item-title {
            font-weight: bold;
            font-size: 11pt;
        }
        .item-company {
            font-style: italic;
            color: #555;
        }
        .item-date {
            font-size: 10pt;
            color: #666;
            white-space: nowrap;
        }
        ul {
            margin: 0;
            padding-left: 15px;
        }
        li {
            margin-bottom: 3px;
        }
        p {
            margin: 0 0 5px 0;
        }
        .skills-list {
            display: flex;
            flex-wrap: wrap;
            gap: 5px;
        }
        .skill-badge {
            background: #eee;
            padding: 2px 6px;
            border-radius: 3px;
            font-size: 9.5pt;
        }
    `;
}

const TEMPLATE_HTML = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>{{{styles}}}</style>
</head>
<body>
    <div class="page">
        <div class="header">
            <h1>{{data.name}}</h1>
            <div class="contact">{{data.contact}}</div>
        </div>

        {{#if data.summary}}
        <div class="section">
            <div class="section-title">Professional Summary</div>
            <p>{{data.summary}}</p>
        </div>
        {{/if}}

        {{#if data.experience}}
        <div class="section">
            <div class="section-title">Experience</div>
            {{#each data.experience}}
            <div class="item">
                <div class="item-header">
                    <div>
                        <span class="item-title">{{this.title}}</span>
                        {{#if this.company}} | <span class="item-company">{{this.company}}</span>{{/if}}
                    </div>
                    <div class="item-date">{{this.date}}</div>
                </div>
                <ul>
                    {{#each this.bullets}}
                    <li>{{this}}</li>
                    {{/each}}
                </ul>
            </div>
            {{/each}}
        </div>
        {{/if}}

        {{#if data.education}}
        <div class="section">
            <div class="section-title">Education</div>
            {{#each data.education}}
            <div class="item">
                <div class="item-header">
                    <div>
                        <span class="item-title">{{this.degree}}</span>
                        {{#if this.school}} | <span class="item-company">{{this.school}}</span>{{/if}}
                    </div>
                    <div class="item-date">{{this.date}}</div>
                </div>
            </div>
            {{/each}}
        </div>
        {{/if}}

        {{#if data.projects}}
        <div class="section">
            <div class="section-title">Projects</div>
            {{#each data.projects}}
            <div class="item">
                <div class="item-header">
                    <span class="item-title">{{this.name}}</span>
                </div>
                <p>{{this.description}}</p>
                {{#if this.bullets}}
                <ul>
                    {{#each this.bullets}}
                    <li>{{this}}</li>
                    {{/each}}
                </ul>
                {{/if}}
            </div>
            {{/each}}
        </div>
        {{/if}}

        {{#if data.skills}}
        <div class="section">
            <div class="section-title">Skills</div>
            <div class="skills-list">
                {{#each data.skills}}
                <span class="skill-badge">{{this}}</span>
                {{/each}}
            </div>
        </div>
        {{/if}}
    </div>
</body>
</html>
`;

/**
 * Generates a PDF buffer from the JSON resume data
 */
async function generatePDF(resumeData, templateName) {
    const compiledTemplate = Handlebars.compile(TEMPLATE_HTML);
    const html = compiledTemplate({
        data: resumeData,
        styles: getTemplateCSS(templateName)
    });

    // Launch robust puppeteer instance
    const browser = await puppeteer.launch({
        headless: 'new',
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });

    const pdfBuffer = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: { top: '0', right: '0', bottom: '0', left: '0' } // handled by CSS
    });

    await browser.close();
    return pdfBuffer;
}

module.exports = {
    generatePDF
};
