# DocumentDB Whitepaper

This repository contains the markdown source files for the DocumentDB whitepaper.

## Files

- `WP-01-ExecutiveSummary.md` - Executive Summary
- `WP-02-The-Context.md` - The Context: Document Store Ecosystem and Developer Needs
- `WP-03-Introducing-OpenSource-DocumentDB-Project.md` - Introducing the Open Source DocumentDB Project
- `WP-04-Azure-DocumentDB.md` - Azure DocumentDB: Enterprise-Ready Document Database Platform
- `WP-05-AI-Readiness.md` - AI Readiness
- `WP-06-AzureDocumentDB-Performance-Scale-Cost.md` - Azure DocumentDB: Performance, Scale, and Cost
- `WP-07-Customer-Scenarios.md` - Customer Scenarios
- `WP-08-Roadmap-Community-Engagement.md` - Roadmap and Community Engagement
- `WP-09-Conclusion.md` - Conclusion
- `WP-10-Appendix.md` - Appendix

## Add a pagebreak (``` is necessary)

```{=openxml}
<w:p><w:r><w:br w:type="page"/></w:r></w:p>
```

## Generating the Word Document

To generate the complete Word document from the markdown files:

```bash
pandoc WP-00-Cover.md WP-01-ExecutiveSummary.md WP-02-The-Context.md WP-03-Introducing-OpenSource-DocumentDB-Project.md WP-04-Azure-DocumentDB.md WP-05-AI-Readiness.md WP-06-AzureDocumentDB-Performance-Scale-Cost.md WP-07-Customer-Scenarios.md WP-08-Roadmap-Community-Engagement.md WP-09-Conclusion.md WP-10-Appendix.md --reference-doc="Whitepaper Template.dotx" -o DocumentDB-Whitepaper.docx
```

This command:

- Combines all WP-\*.md files in order
- Uses the Word template for formatting
- Ignores YAML frontmatter
- Outputs to `DocumentDB-Whitepaper.docx`

## Prerequisites

- [Pandoc](https://pandoc.org/) must be installed
- On macOS: `brew install pandoc`
