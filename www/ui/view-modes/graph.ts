function getCtx2(this: GraphMode, id: string): CanvasRenderingContext2D {
    const canv = dom_getelorthrow(`#${CSS.escape(id)}`, this.win.HTMLCanvasElement, this.win.document)
    return canv.getContext("2d") as CanvasRenderingContext2D
}


let groupBySelect = document.getElementById("group-by") as HTMLSelectElement
let typeSelection = document.getElementById("chart-type") as HTMLSelectElement

let groupByInput = document.getElementById("group-by-expr") as HTMLInputElement

const _charts: Record<string, any> = {}

const _chartsToRun: any[] = []

function ChartManager(this: GraphMode, name: string, mkChart: (entries: InfoEntry[]) => Promise<any>) {
    _charts[name] = null
    _chartsToRun.push(async function(entries: InfoEntry[]) {
        let chrt = _charts[name]
        if (chrt) {
            chrt.destroy()
        }
        _charts[name] = await mkChart(entries)
    })
    return _chartsToRun[_chartsToRun.length - 1]
}

function mkPieChart(ctx: CanvasRenderingContext2D, labels: string[], data: number[] | {label: string, data: number[]}[], labelText: string, colors: string[] = []) {
    let usableData = data
    if (typeof data[0] === 'object') {
        usableData = data[0].data
    }
    let obj = {
        type: 'pie',
        data: {
            labels: labels,
            datasets: [{
                label: labelText,
                data: usableData,
                borderWidth: 1,
            }]
        },
        options: {
            plugins: {
                legend: {
                    labels: {
                        color: getCSSProp("--text-color", "white"),
                    }
                },
                title: {
                    color: getCSSProp("--text-color", "white"),
                    display: true,
                    text: labelText,
                }
            },
            responsive: true
        }
    }
    if (colors.length) {
        //@ts-ignore
        obj.data.datasets[0].backgroundColor = colors
    }
    //@ts-ignore
    return new Chart(ctx, obj)
}

function mkBubbleChart(ctx: CanvasRenderingContext2D, x: any[], y: any[] | {label: string, data: number[]}[], labelText: string) {
    //@ts-ignore
    return new Chart(ctx, {
        type: "bubble",
        data: {
            labels: x,
            datasets: typeof y[0] === 'number'
                ?  [{
                        label: labelText,
                        data: y,
                        borderWidth: 1,
                        backgroundColor: "#95bdff"
                    }]
                : y
        },
        options: {
            plugins: {
                legend: {
                    labels: {
                        color: getCSSProp("--text-color", "white"),
                    }
                },
                title: {
                    color: getCSSProp("--text-color", "white"),
                    display: true,
                    text: labelText,
                }
            },
            responsive: true
        }
    })
}

function mkBarChart(ctx: CanvasRenderingContext2D, x: any[], y: number[] | {label: string, data: number[]}[], labelText: string) {
    //@ts-ignore
    return new Chart(ctx, {
        type: 'bar',
        data: {
            labels: x,
            datasets: typeof y[0] === 'number'
                ?  [{
                        label: labelText,
                        data: y,
                        borderWidth: 1,
                        backgroundColor: "#95bdff"
                    }]
                : y
        },
        options: {
            plugins: {
                title: {
                    display: true,
                    text: labelText,
                    color: getCSSProp("--text-color", "white")
                },
                legend: {
                    labels: {
                        color: getCSSProp("--text-color", "white")
                    }
                }
            },
            responsive: true,
            scales: {
                y: {
                    grid: {
                        color: "grey"
                    },
                    ticks: {
                        color: getCSSProp("--text-color", "white")
                    },
                    beginAtZero: true,
                    stacked: true
                },
                x: {
                    grid: {
                        color: "grey"
                    },
                    ticks: {
                        color: getCSSProp("--text-color", "white")
                    },
                    stacked: true
                }
            }
        }
    })
}

function chartAddChart(this: GraphMode) {
    const form = document.getElementById("add-chart") as HTMLFormElement
    const data = new FormData(form)
    const yForm = data.get("y-formula")
    const xForm = data.get("x-formula")
    const name = data.get("chart-name")?.toString() || "new-chart"

    const canvPar = document.createElement("div")
    const canv = document.createElement("canvas")
    canv.id = name
    canvPar.append(canv)

    this.win.document.getElementById("graph-output")?.querySelector("div")?.append(canvPar)

    ChartManager.call(this, name, async entries => {
        let y = []
        let x = []
        const yExpr = yForm?.toString() || "0"
        const xExpr = xForm?.toString() || "1"
        for (let $0 of entries) {
            y.push(eval(yExpr))
            x.push(eval(xExpr))
        }

        x = x.sort()

        return mkXTypeChart(getCtx2.call(this, name), x, y, name)
    })(ui_selected())
}

function mkXTypeChart(ctx: CanvasRenderingContext2D, x: any[], y: any[] | {label: string, data: number[]}[], labelText: string) {
    const ty = typeSelection.value
    if (ty === "bar") {
        return mkBarChart(ctx, x, y, labelText)
    } else if (ty === 'bar-percentage') {
        let newData: {label: string, data: number[]}[] = []
        for(let col of y as { label: string, data: number[]}[]) {
            let newCol = {label: col.label, data: [...col.data]}
            for(let colNr = 0; colNr < col.data.length; colNr++) {
                newCol.data[colNr] = Number((col.data[colNr] / (y as {label: string, data: number[]}[]).reduce((p, c) => p + c.data[colNr], 0) * 100).toFixed(4))
            }
            newData.push(newCol)
        }
        return mkBarChart(ctx, x, newData, labelText)
    } else if (ty === "bubble") {
        return mkBubbleChart(ctx, x, y, labelText)
    } else {
        if (typeof y[0] === 'object') {
            y = y[0].data
        }
        let totalY = ty === "pie-percentage"
            ? y.reduce((p, c) => p + c, 0)
            : 0

        //sort y values, keep x in same order as y
        //this makes the pie chart look better

        //put x, y into a dict so that a given x can be assigned to a given y easily
        let dict: Record<any, any> = {}
        for (let i = 0; i < y.length; i++) {
            dict[x[i]] = ty === 'pie-percentage' ? y[i] / totalY * 100 : y[i]
        }

        //sort entries based on y value
        const sorted = Object.entries(dict).sort(([_, a], [__, b]) => b - a)

        //y is the 2nd item in the entry list
        y = sorted.map(i => i[1])
        //x is the 1st item in the entry list
        x = sorted.map(i => i[0])

        return mkPieChart(ctx, x, y as any[], labelText)
    }
}

function getWatchTime(watchCount: number, meta: MetadataEntry): number {
    if (!meta.MediaDependant) {
        return 0
    }
    let data
    try {
        data = JSON.parse(meta.MediaDependant)
    }
    catch (err) {
        console.error("Could not parse json", meta.MediaDependant)
        return 0
    }
    let length = 0
    for (let type of ["Show", "Movie"]) {
        if (!(`${type}-length` in data)) {
            continue
        }
        length = Number(data[`${type}-length`])
        break
    }
    if (isNaN(length)) {
        return 0
    }
    return length * watchCount
}

function fillGap(obj: Record<any, any>, label: string) {
    obj[label] = []
    if (!((Number(label) + 1) in obj)) {
        fillGap(obj, String(Number(label) + 1))
    }
}

async function organizeDataByExpr(entries: InfoEntry[]): Promise<Record<string, InfoEntry[]>> {
    let expr = groupByInput.value

    let group: Record<string, InfoEntry[]> = Object.groupBy(entries, item => {
        let meta = findMetadataById(item.ItemId)
        let user = findUserEntryById(item.ItemId)
        let names = Object.keys(item).concat(Object.keys(meta)).concat(Object.keys(user)).concat(["GeneralRating"])
        let vals = Object.values(item).concat(Object.values(meta)).concat(Object.values(user)).concat([(meta?.Rating || 0) / (meta?.RatingMax || 1) * 100 ])
        return Function(...names, `return ${expr}`)(...vals)
    }) as Record<string, InfoEntry[]>
    //Sometimes there's just empty groups i'm not sure why
    for (let key in group) {
        if (group[key].length === 0) {
            delete group[key]
        }
    }
    return group
}

async function organizeData(entries: InfoEntry[], sortBy: string): Promise<[string[], {label: string, data: InfoEntry[][]}[]]> {
    let groupBy = groupBySelect.value

    const groupings: Record<string, (i: InfoEntry) => string | string[] | number | number[]> = {
        "Year": i => items_getAllEntries()[String(i.ItemId)].meta.ReleaseYear,
        "Decade": i => {
            const year = String(items_getAllEntries()[String(i.ItemId)].meta.ReleaseYear)
            if (year == "0") {
                return "0"
            }
            let century = year.slice(0, 2)
            let decade = year.slice(2)[0]
            return `${century}${decade}0s`
        },
        "Century": i => {
            const year = String(items_getAllEntries()[String(i.ItemId)].meta.ReleaseYear)
            if (year == "0") {
                return "0"
            }
            let century = year.slice(0, 2)
            return `${century}00s`
        },
        "Type": i => i.Type,
        "Format": i => api_formatsCache()[i.Format] || "N/A",
        "Status": i => items_getAllEntries()[String(i.ItemId)].user.Status,
        "View-count": i => items_getAllEntries()[String(i.ItemId)].user.ViewCount,
        "Is-anime": i => (i.ArtStyle & 1) == 1 ? 'true' : 'false',
        "Item-name": i => i.En_Title,

        "Tags": i => i.Tags || [],
        "Year-planned":  i => items_getEntry(i.ItemId).events
                            .filter(v => "Planned" === v.Event)
                            .map(v => (new Date(items_eventTimeEstimate(v))).getFullYear()),

        "Year-started": i => items_getEntry(i.ItemId).events
                            .filter(v => ["Viewing", "Started"].includes(v.Event))
                            .map(v => (new Date(items_eventTimeEstimate(v))).getFullYear()),
        "Year-finished": i => items_getEntry(i.ItemId).events
                            .filter(v => "Finished" === v.Event)
                            .map(v => (new Date(items_eventTimeEstimate(v))).getFullYear()),
        "Generes": i => JSON.parse(findMetadataById(i.ItemId).Genres || "[]"),
        "Recommender": i => JSON.parse(i.RecommendedBy || "[]")
    }

    let data: Record<string, InfoEntry[]> = {}

    const groupbylist = (entries: InfoEntry[], data: Record<string, InfoEntry[]>, lgetter: (e: InfoEntry) => any[]) => {
        for(let e of entries) {
            for(let item of lgetter(e)) {
                if(data[item]) {
                    data[item].push(e)
                } else {
                    data[item] = [e]
                }
            }
        }
    }

    let grouping = groupings[groupBy]
    if (!grouping && groupByInput.value) {
        grouping = item => {
            let meta = findMetadataById(item.ItemId)
            let user = findUserEntryById(item.ItemId)
            let names = Object.keys(item).concat(Object.keys(meta)).concat(Object.keys(user)).concat(["GeneralRating"])
            let vals = Object.values(item).concat(Object.values(meta)).concat(Object.values(user)).concat([(meta?.Rating || 0) / (meta?.RatingMax || 1) * 100 ])
            return Function(...names, `return ${groupByInput.value}`)(...vals)
        }
    }

    let sample = grouping(entries[0])
    if (Array.isArray(sample)) {
        groupbylist(entries, data, grouping as (i: InfoEntry) => string[] | number[])
    } else {
        data = Object.groupBy(entries, grouping as (i: InfoEntry) => string | number) as Record<string, InfoEntry[]>
    }

    //filling in years messes up the sorting, idk why
    if (sortBy == "") {
        //this is the cutoff year because this is when jaws came out and changed how movies were produced
        const cutoffYear = 1975
        if (groupBy === "Year") {
            let highestYear = +Object.keys(data).sort((a, b) => +b - +a)[0]
            for (let year in data) {
                let yearInt = +year
                if (highestYear === yearInt) break
                if (yearInt < cutoffYear) continue
                if (!((yearInt + 1) in data)) {
                    fillGap(data, String(yearInt + 1))
                }
            }
        }
    }

    let x = Object.keys(data)
    let y = Object.values(data)
    if (sortBy == "rating") {
        let sorted = Object.entries(data).sort((a, b) => {
            let aRating = a[1].reduce((p, c) => {
                let user = findUserEntryById(c.ItemId)
                return p + (user?.UserRating || 0)
            }, 0)
            let bRating = b[1].reduce((p, c) => {
                let user = findUserEntryById(c.ItemId)
                return p + (user?.UserRating || 0)
            }, 0)

            return bRating / b[1].length - aRating / a[1].length
        })
        x = sorted.map(v => v[0])
        y = sorted.map(v => v[1])
    } else if (sortBy === "cost") {
        let sorted = Object.entries(data).sort((a, b) => {
            let aCost = a[1].reduce((p, c) => {
                return p + items_getEntry(c.ItemId).getLastPurchasePrice()
            }, 0)
            let bCost = b[1].reduce((p, c) => {
                return p + items_getEntry(c.ItemId).getLastPurchasePrice()
            }, 0)

            return bCost - aCost
        })
        x = sorted.map(v => v[0])
        y = sorted.map(v => v[1])
    }

    const subgroup = (document.getElementById("subgroup") as HTMLSelectElement).value

    if(subgroup) {
        let datasets: {[key: string]: InfoEntry[][]} = {}
        let count = 0

        let grouping = groupings[subgroup]
        let sample = grouping(entries[0])

        for(let set of y) {
            let groups = {}
            if (Array.isArray(sample)) {
                groupbylist(set, groups, grouping as (i: InfoEntry) => string[] | number[])
            } else {
                groups = Object.groupBy(set, grouping as (i: InfoEntry) => string | number) as Record<string, InfoEntry[]>
            }
            let accounted = new Set
            for(let group in groups) {
                accounted.add(group)
                if (!(group in datasets)) {
                    datasets[group] = []
                    //fill in the gaps
                    for(let i = 0; i < count; i++) {
                        datasets[group].push([])
                    }
                }
                datasets[group].push(groups[group as keyof typeof groups]!)

            }
            count++
            for(let group in datasets) {
                // this one is blank
                if(!(accounted.has(group))) {
                    datasets[group].push([])
                }
            }
        }

        let outY = []
        for(let group in datasets) {
            outY.push({label: group, data: datasets[group]})
        }

        return [x, outY]
    }

    return [x, [{label: groupBy, data: y}]]
}

function sortXY(x: string[], y: any[]) {
    let associated: Record<string, any> = {}
    for (let i = 0; i < x.length; i++) {
        associated[x[i]] = y[i]
    }

    let associatedList = Object.entries(associated).sort(([_, a], [__, b]) => b - a)
    x = associatedList.map(x => x[0])
    y = associatedList.map(x => x[1])
    return [x, y]
}


function makeGraphs(entries: InfoEntry[]) {
    for (const chart of _chartsToRun) {
        chart(entries)
    }
}

function destroyCharts() {
    for (let chName in _charts) {
        let chrt = _charts[chName]
        if (chrt) {
            chrt.destroy()
            _charts[chName] = null
        }
    }
}

type GraphMode = Mode

var GraphMode: ModeConstructor<GraphMode> = function(this: GraphMode, output?: HTMLElement | DocumentFragment, win?: Window & typeof globalThis) {
    ModePrimitives.setup.call(this, output, win)

    groupBySelect = this.win.document.getElementById("group-by") as HTMLSelectElement
    typeSelection = this.win.document.getElementById("chart-type") as HTMLSelectElement

    groupByInput = this.win.document.getElementById("group-by-expr") as HTMLInputElement

    let subgroupByInput = this.win.document.getElementById("subgroup") as HTMLInputElement

    subgroupByInput.onchange = groupByInput.onchange = function() {
        makeGraphs(items_getSelected())
    }

    groupBySelect.onchange = typeSelection.onchange = function() {
        makeGraphs(items_getSelected())
    }

    destroyCharts()

    const addChart = this.win.document.getElementById("add-chart")

    if (addChart)
        addChart.onsubmit = () => {
            chartAddChart.call(this)
        }

    ChartManager.call(this, "watch-time-by-year", async (entries) => {
        let sortBy = this.win.document.getElementsByName("sort")[0] as HTMLInputElement
        let [years, data] = await organizeData(entries, sortBy.value)

        let watchTimes = data
            .map(v => {
                return {
                    label: v.label,
                    data: v.data.map(i => i.map(i => {
                        let watchCount = items_getAllEntries()[String(i.ItemId)].user.ViewCount
                        let thisMeta = items_getAllEntries()[String(i.ItemId)].meta
                        let watchTime = getWatchTime(watchCount, thisMeta)
                        return watchTime / 60
                    }).reduce((p, c) => p + c, 0))
                }
            });


        return mkXTypeChart(getCtx2.call(this, "watch-time-by-year"), years, watchTimes, "Watch time")
    })

    // ChartManager.call(this, "adj-rating-by-year", async (entries) => {
    //     let sortBy = this.win.document.getElementsByName("sort")[0] as HTMLInputElement
    //     let [years, data] = await organizeData(entries, sortBy.value)
    //
    //     let items = data
    //     let totalItems = 0
    //     let totalRating = 0
    //     for (let item of items) {
    //         totalItems += item.data.map(v => v.length).reduce((p, c) => p + c, 0)
    //         totalRating += item.data.map(v => v.reduce((p, c) => p + items_getAllEntries()[String(c.ItemId)].user.UserRating, 0))
    //                             .reduce((p, c) => p + c, 0)
    //     }
    //     let avgItems = totalItems / items.length
    //     let generalAvgRating = totalRating / totalItems
    //     const ratings = data
    //         .map(v => {
    //             let ratings = v.map(i => {
    //                 let thisUser = items_getAllEntries()[String(i.ItemId)].user
    //                 return thisUser.UserRating
    //             })
    //             let totalRating = ratings
    //                 .reduce((p, c) => (p + c), 0)
    //
    //             let avgRating = totalRating / v.length
    //             // let min = Math.min(...ratings)
    //
    //             return (avgRating - generalAvgRating) + (v.length - avgItems)
    //
    //             // return (avgRating + v.length / (Math.log10(avgItems) / avgItems)) + min
    //         })
    //
    //     return mkXTypeChart(getCtx2.call(this, "adj-rating-by-year"), years, ratings, 'adj ratings')
    // })
    //
    ChartManager.call(this, "cost-by-format", async (entries) => {
        entries = entries.filter(v => items_getEntry(v.ItemId).getLastPurchasePrice() > 0)
        let sortBy = this.win.document.getElementsByName("sort")[0] as HTMLInputElement
        let [labels, data] = await organizeData(entries, sortBy.value)
        let totals = data.map(
            v => {
                return {
                    label: v.label,
                    data: v.data.map(v => v.reduce((p, c) => p + items_getEntry(c.ItemId).getLastPurchasePrice(), 0))
                }
            }
        )

        return mkXTypeChart(getCtx2.call(this, "cost-by-format"), labels, totals, "Cost by")
    })

    ChartManager.call(this, "rating-by-year", async (entries) => {
        const rbyCtx = getCtx2.call(this, "rating-by-year")
        let sortBy = this.win.document.getElementsByName("sort")[0] as HTMLInputElement
        let [years, data] = await organizeData(entries, sortBy.value)
        const ratings = data
            .map(v => {
                return {
                        label: v.label,
                        data: v.data.map(i => i.map(i => {
                            let thisUser = items_getAllEntries()[String(i.ItemId)].user
                            return thisUser.UserRating
                        }).reduce((p, c, i) => (p * i + c) / (i + 1), 0))
                    }
                }
            )

        return mkXTypeChart(rbyCtx, years, ratings, 'ratings')
    })

    ChartManager.call(this, "general-rating-by-year", async (entries) => {
        let sortBy = this.win.document.getElementsByName("sort")[0] as HTMLInputElement
        let [years, data] = await organizeData(entries, sortBy.value)
        const ratings = data.map(v => {
            return {
                label: v.label,
                data: v.data.map(i => i.map(i => {
                    let meta = findMetadataById(i.ItemId)
                    let rating = meta?.Rating
                    let max = meta?.RatingMax
                    if (rating && max) {
                        return (rating / max) * 100
                    }
                    return 0
                }).reduce((p, c, i) => (p * i + c) / (i + 1), 0))
            }
        })
        return mkXTypeChart(getCtx2.call(this, "general-rating-by-year"), years, ratings, "general ratings")
    })

    ChartManager.call(this, "rating-disparity-graph", async (entries) => {
        let sortBy = this.win.document.getElementsByName("sort")[0] as HTMLInputElement
        let [years, data] = await organizeData(entries, sortBy.value)
        const disparity = data.map(v => {
            return {
                label: v.label,
                data: v.data.map(i => i.map(i => {
                    let meta = findMetadataById(i.ItemId)
                    let user = findUserEntryById(i.ItemId)
                    let rating = meta?.Rating
                    let max = meta?.RatingMax
                    if (rating && max) {
                        let general = items_normalizeRating(rating, max)
                        return (user?.UserRating || 0) - general
                    }
                    return user?.UserRating || 0
                }).reduce((p, c) => p + c, 0))
            }
        })
        return mkXTypeChart(getCtx2.call(this, "rating-disparity-graph"), years, disparity, "Rating disparity")
    })

    ChartManager.call(this, "by-year", async (entries) => {
        let sortBy = this.win.document.getElementsByName("sort")[0] as HTMLInputElement
        const ctx = getCtx2.call(this, "by-year")
        let [years, data] = await organizeData(entries, sortBy.value)
        const counts = data.map(v => {
            return { label: v.label, data: v.data.map(v => v.length) }
        })

        return mkXTypeChart(ctx, years, counts, '#items')
    })
} as any

GraphMode.prototype.close = function(this: GraphMode) {
    if (this.container)
        this.container.remove()
    else this.clearSelected()
}

GraphMode.prototype.add = function(this: GraphMode, entry: InfoEntry) {
    items_loadAll(entry.ItemId).then(() => {
        makeGraphs(items_getSelected())
    })
    return this.win.document.getElementById("graph-output") as HTMLElement
}

GraphMode.prototype.sub = function(this: GraphMode, entry: InfoEntry) {
    makeGraphs(items_getSelected())
}

GraphMode.prototype.addList = function(this: GraphMode, entries: InfoEntry[]) {
    items_getAllForIfNotGotten(entries.map(v => v.ItemId)).then(() => {
        makeGraphs(items_getSelected())
    })
}

GraphMode.prototype.subList = function(this: GraphMode, entries: InfoEntry[]) {
    destroyCharts()
}

GraphMode.prototype.clearSelected = function(this: GraphMode, ) {
    destroyCharts()
}

GraphMode.prototype.mkcontainers = function(this: GraphMode, into: HTMLElement | DocumentFragment) {
    const c = this.mkcontainer()
    into.append(c)
    return { container: c, output: c }
}

GraphMode.prototype.mkcontainer = function(this: GraphMode, ) {
    return document.createElement("graph-template")
}

GraphMode.prototype.chwin = function(this: GraphMode, win: Window & typeof globalThis) {
    const container = ModePrimitives.chwin.call(this, win)

    destroyCharts()
    this.win = win
    groupBySelect = container.querySelector("#group-by") as HTMLSelectElement
    typeSelection = container.querySelector("#chart-type") as HTMLSelectElement

    groupByInput = container.querySelector("#group-by-expr") as HTMLInputElement
    groupByInput.onchange = function() {
        makeGraphs(items_getSelected())
    }

    groupBySelect.onchange = typeSelection.onchange = function() {
        makeGraphs(items_getSelected())
    }
    makeGraphs(items_getSelected())

    return container
}

mode_register("graph", GraphMode)
