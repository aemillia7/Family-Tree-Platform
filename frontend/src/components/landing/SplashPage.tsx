import landingBg from '../../assets/background.jpg'
import familyTreeImg from '../../assets/familyTree.png'


type Props = {
    onLoginClick: () => void
    onSignupClick: () => void
}   
   
export default function SplashPage({ onLoginClick, onSignupClick }: Props) {
    return (
        <div className="splash-page" style={{ backgroundImage: `url(${landingBg})` }}>
            <div className="top-nav">
                <a href="#about" className="top-nav-link">About</a>
                <a href="#guide" className="top-nav-link">Guide</a>

                <button
                    className="top-signup-button"
                    onClick={onLoginClick}
                >
                    Log In
                </button>
            </div>

            <section className="splash-content">
                <div className="splash-left">
                    <h1 className="splash-title">
                        Family means no one gets left behind or forgotten...
                    </h1>

                    <p className="splash-subtitle">
                        Discover, build and explore your family history in one place.
                    </p>

                    <button
                        className="start-tree-button"
                        onClick={onSignupClick}
                    >
                        Start Your Tree
                    </button>
                </div>

                <div className="splash-right">
                    <div className="tree-wrap">
                        <div className="tree-glow" />
                        <img
                            src={familyTreeImg}
                            alt="Family tree"
                            className="splash-tree-image"
                        />
                    </div>
                </div>
            </section>
            
            <section id="about" className="about-section">
                <div className="about-card">
                    <h2>About Ancestral Heritage</h2>

                    <p>
                        Ancestral Heritage is a family tree platform designed to help users create,
                        explore and maintain their family history in a simple and visual way.
                        The system allows users to build family trees, add relatives, manage
                        personal information and represent family relationships clearly.
                    </p>

                    <p>
                        The platform focuses on flexibility, because real family histories are often
                        incomplete or complex. Users can work with missing or unknown information, create
                        different branches, copy existing branches and continue developing their
                        tree without losing previous versions.
                    </p>

                    <p>
                        The main goal of the system is to provide a convenient digital space where
                        people can organize family trees, understand connections between
                        generations and keep important information available for the future.
                    </p>
                </div>
            </section>

            <section id="guide" className="guide-section">
                <div className="guide-card">
                    <h2>How to Use the Platform</h2>

                    <p>
                        To begin, create an account or log in to your existing profile. Once inside,
                        you can create a new family tree and start adding people to it.
                    </p>

                    <p>
                        Each person can be connected through relationships such as parent, child,
                        spouse, sibling, half-sibling. You can edit, update or remove individuals at any time.
                    </p>

                    <p>
                        The platform also allows you to create multiple branches. You can copy
                        existing branches or start new ones from scratch, making it easier to
                        explore different versions of your family history.  Users can also work on separate 
                        sub-trees independently and later merge them into one complete family tree.
                        This is useful when different parts of the family are researched separately or when
                        users want to organize complex family information step by step.
                    </p>

                    <p>
                        Use the search bar to quickly find individuals in your tree and navigate
                        through generations more efficiently. Click on a person in the tree to open a side panel with all available
                        information. From this panel, users can view personal details, edit information,
                        add relatives, anonymise a person or remove them from the tree.
                    </p>
                </div>
            </section>
            <a href="#" className="back-to-top-button" aria-label="Back to top">
               ↑
            </a>
        </div>
    )
}