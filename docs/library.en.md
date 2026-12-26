[Home](../README.en.md) · [Deutsch](library.de.md)

# Bring a character into your own world

A **card** describes a character. A **persona** is a template for the role you play. A **world** holds a description and optional structured facts. A **lorebook** collects such facts. A **group** connects templates for a story.

## Example · The ferry

1. Open **Characters → Import**, or **Personas** for a player role. Pick a local file. Review names, scenario, rights, pictures, skipped fields and references. Select only what you want. Include any missing targets or deselect their links. Confirm to create copies. A suffix such as “(2)” identifies another template.
2. Under **Worlds**, create “North Harbour”. Put “The ferry leaves from the old quay” in the general description. Create a structured entry for a spare key. Let only the harbour master know its location. A keyword such as “key” affects relevance. The audience controls knowledge. Keep the secret out of the general description.
3. Use **Worlds → Import** for a separate book. Review locked entries individually before enabling them. Attach additional books to a world, character or story. Keywords, secondary conditions, location, participants and priority affect selection. The book budget limits space in the model context. An always-relevant entry skips keyword matching while keeping its audience restrictions.
4. Select **New story → Use existing characters and worlds**. Choose your cast and world. Use or skip the original scenario and greeting independently. `{{user}}` means your role. `{{char}}` means the card character. Multiple people described in free text remain one role. The story uses copies.
5. Under **Export**, choose **RPfFree · Include linked templates** when available for a connected world. Inspect motives, secrets, free text, pictures, metadata and usage rights. Disabled information can still appear in a file. Share only cleared material.

## Formats in this build

|File|Read|Write and limitations|
|---|---|---|
|RPfFree library 1 · `.rpffree.json`|Individual or linked templates|Characters, personas, groups and worlds with supported links and selected images. Preferred for reuse in RPfFree.|
|Character Card JSON|V1 and compatible legacy data, V2, V3|V2 and V3 from **Characters**. No V1 writer.|
|Card PNG|Supported embedded records such as `chara` or `ccv3`|V3 with a selected portrait. An ordinary photo has no card data.|
|CHARX|Supported unencrypted archive with V3 `card.json`|V3 with supported local images.|
|AICC|`aicc_card` 1.0 JSON and supported manifest bundles including multiple cards. Some tagged PNG variants can be read.|AICC 1.0 JSON only. No bundle or AICC PNG writer.|
|Lorebook V3 / World Info|JSON, supported embedded books and simple world JSON|Both JSON types from a world with structured entries. Only public facts without location or character bindings.|
|Images|Supported PNG, JPEG and WebP files|Depends on format and selection. External URLs are never fetched automatically.|

Select books explicitly when exporting third-party cards. The first uses the standard field. Further books use an RPfFree extension other applications may ignore. Personas and groups export in the native format. Exchange files omit workspace history and server configuration. Keep a separate [backup](operations.en.md).

## Choose the destination

**Your library** · Choose the linked RPfFree package for a world with its supported templates and references. Restricted facts are readable in the file. Sensitive templates require an additional confirmation. Check free text and image metadata yourself.

**Other apps** · V2 JSON has no standard portrait. V3 PNG carries the portrait directly. CHARX bundles image files. V3 and AICC JSON use embedded image data. Readers may ignore extra images, rights information or traits in extensions. AICC provides dedicated appearance, background and speech fields. Verify artwork and licences at the destination. External cards omit memory notes and development history.

**Sharing worlds** · Lorebook V3 and World Info include only enabled public entries without place or character restrictions or regular expressions. They omit world text, world images and protected facts. World Info is app-specific. Check triggers and ordering after import. Keep a separate backup.

**Limits.** Up to 24 MiB per import, 80 templates and 40 images, with up to 8 MiB per raster image. Dimensions, per-card assets and unpacked archives have additional limits. Use HTTPS or localhost if integrity checking is unavailable. Imported scripts and system instructions are not activated as program rules. Review free text anyway. Unknown extensions, advanced triggers and metadata can be lost. Keep the originals. This table describes implemented paths and cannot guarantee compatibility with every third-party file.
