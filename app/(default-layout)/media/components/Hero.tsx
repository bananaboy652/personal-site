import styles from "./Hero.module.css"
import Opening from "../../components/Opening"

const title = "Videos and Books"

export default function Hero(){

    return(
        <>
            <Opening title={title} below="Library" to="library" />
            <div id="library" data-below className={styles.main}>
                <p>Most of my education so far at least, has not (entirely) come from any school.
                    A lot of it has also come from the vast amount of YouTube I’ve watched, and
                    some from the few books I’ve read. Below is a collection of most of them, a
                    little digital library of mine.
                </p>
            </div>
        </>
    )
}
